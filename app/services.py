from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models


def resolve_sale_unit_price(
    producto: models.Producto,
    cantidad_cajas: int,
    custom_price: float | None = None,
) -> float:
    if custom_price is not None:
        return round(float(custom_price), 2)
    if (
        producto.precio_mayorista_caja
        and producto.precio_mayorista_caja > 0
        and cantidad_cajas >= (producto.cantidad_mayorista or 10)
    ):
        return round(float(producto.precio_mayorista_caja), 2)
    return round(float(producto.precio_caja), 2)


def _sync_bodega_breakdown(producto: models.Producto) -> None:
    if producto.unidades_por_caja and producto.unidades_por_caja > 0:
        producto.canastillas_vacias = producto.envases_retornables // producto.unidades_por_caja
        producto.botellas_sueltas = producto.envases_retornables % producto.unidades_por_caja


def record_movement(
    db: Session,
    producto: models.Producto,
    tipo: str,
    cantidad_cajas: int,
    observacion: str | None,
    *,
    cliente_obj: models.Cliente | None = None,
    cliente_nombre: str | None = None,
    usuario_id: int | None = None,
    proveedor_obj: models.Proveedor | None = None,
    numero_factura: str | None = None,
    precio_compra: float = 0.0,
    precio_unitario_in: float | None = None,
    fecha_mov: datetime | None = None,
    estado_pago_in: str = "CANCELADO",
    monto_pagado: float | None = None,
    estado_cajas_in: str = "CANCELADO",
    cajas_entregadas_in: int | None = None,
    envases_entregados: int = 0,
    envases_devuelto: int = 0,
) -> models.Movimiento:
    if tipo == "SALIDA" and producto.stock_cajas < cantidad_cajas:
        raise HTTPException(
            status_code=409,
            detail=f"Stock insuficiente. Disponible: {producto.stock_cajas} cajas.",
        )

    producto.stock_cajas += cantidad_cajas if tipo == "ENTRADA" else -cantidad_cajas
    if envases_devuelto:
        producto.envases_retornables += envases_devuelto
        _sync_bodega_breakdown(producto)

    if tipo == "SALIDA":
        precio_unitario = resolve_sale_unit_price(producto, cantidad_cajas, precio_unitario_in)
        total_bs = round(cantidad_cajas * precio_unitario, 2)
        if estado_pago_in == "DEBE":
            pagado = 0.0
        elif estado_pago_in == "CANCELADO" and monto_pagado is None:
            pagado = total_bs
        else:
            pagado = total_bs if monto_pagado is None else round(float(monto_pagado), 2)
        if pagado > total_bs:
            raise HTTPException(
                status_code=422,
                detail=f"El monto pagado ({pagado:.2f} Bs) no puede superar el total ({total_bs:.2f} Bs).",
            )
        saldo = round(total_bs - pagado, 2)
        if saldo <= 0:
            estado_pago = "CANCELADO"
            saldo = 0.0
        elif pagado > 0:
            estado_pago = "A_CUENTA"
        else:
            estado_pago = "DEBE"

        pendientes_env = envases_entregados - envases_devuelto
        if envases_entregados == 0 or pendientes_env <= 0:
            estado_cajas = "CANCELADO"
        elif envases_devuelto > 0:
            estado_cajas = "A_CUENTA"
        else:
            estado_cajas = "DEBE"
        cajas_entregadas = envases_devuelto
        cajas_pendientes = pendientes_env
    else:
        precio_unitario = round(float(precio_compra), 2)
        if precio_unitario > 0:
            producto.precio_compra_caja = precio_unitario
        total_bs = round(cantidad_cajas * precio_unitario, 2)
        if estado_pago_in == "CANCELADO":
            pagado = total_bs
            saldo = 0.0
            estado_pago = "CANCELADO"
        elif estado_pago_in == "PRESTADO":
            pagado = 0.0
            saldo = total_bs
            estado_pago = "PRESTADO"
        else:
            pagado = round(float(monto_pagado or 0.0), 2)
            if pagado > total_bs:
                raise HTTPException(
                    status_code=422,
                    detail=f"El monto a cuenta ({pagado:.2f} Bs) no puede superar el total ({total_bs:.2f} Bs).",
                )
            saldo = round(total_bs - pagado, 2)
            estado_pago = "A_CUENTA" if saldo > 0 else "CANCELADO"

        estado_cajas = estado_cajas_in
        if estado_cajas == "CANCELADO":
            cajas_entregadas = cantidad_cajas
            cajas_pendientes = 0
        elif estado_cajas == "PRESTADO":
            cajas_entregadas = 0
            cajas_pendientes = cantidad_cajas
        else:
            cajas_entregadas = int(cajas_entregadas_in or 0)
            if cajas_entregadas > cantidad_cajas:
                raise HTTPException(
                    status_code=422,
                    detail=f"Las cajas entregadas ({cajas_entregadas}) no pueden superar las {cantidad_cajas} cajas compradas.",
                )
            cajas_pendientes = cantidad_cajas - cajas_entregadas

        if cajas_entregadas > 0 and producto.canastillas_vacias > 0:
            producto.canastillas_vacias = max(0, producto.canastillas_vacias - cajas_entregadas)

    nombre_cliente = (
        cliente_obj.nombre
        if cliente_obj
        else (proveedor_obj.nombre if proveedor_obj else cliente_nombre)
    )
    movimiento = models.Movimiento(
        producto_id=producto.id,
        cliente_id=cliente_obj.id if cliente_obj else None,
        usuario_id=usuario_id,
        proveedor_id=proveedor_obj.id if proveedor_obj else None,
        numero_factura=numero_factura.strip() if numero_factura and numero_factura.strip() else None,
        tipo=tipo,
        cantidad_cajas=cantidad_cajas,
        precio_unitario=precio_unitario,
        total_bs=total_bs,
        monto_pagado=pagado,
        saldo_pendiente_bs=saldo,
        estado_pago=estado_pago,
        estado_cajas=estado_cajas,
        cajas_entregadas=cajas_entregadas,
        cajas_pendientes=cajas_pendientes,
        observacion=observacion.strip() if observacion and observacion.strip() else None,
        cliente=nombre_cliente,
        envases_entregados=envases_entregados,
        envases_devuelto=envases_devuelto,
        envases_pendientes=envases_entregados - envases_devuelto,
        fecha=fecha_mov or datetime.now(),
    )
    db.add(movimiento)
    try:
        db.commit()
        db.refresh(movimiento)
    except SQLAlchemyError:
        db.rollback()
        raise
    return movimiento


def get_clients_with_debts(db: Session) -> list[dict]:
    clientes = db.query(models.Cliente).order_by(models.Cliente.nombre.asc()).all()
    debt_rows = (
        db.query(
            models.Movimiento.cliente_id,
            func.coalesce(func.sum(models.Movimiento.saldo_pendiente_bs), 0.0).label("deuda_dinero"),
            func.coalesce(func.sum(models.Movimiento.envases_pendientes), 0).label("deuda_envases"),
            func.coalesce(func.sum(models.Movimiento.total_bs), 0.0).label("total_compras"),
            func.count(models.Movimiento.id).label("num_movimientos"),
        )
        .filter(models.Movimiento.cliente_id.isnot(None), models.Movimiento.tipo == "SALIDA")
        .group_by(models.Movimiento.cliente_id)
        .all()
    )
    debt_map = {row.cliente_id: row for row in debt_rows}

    result = []
    for c in clientes:
        stats = debt_map.get(c.id)
        deuda_dinero = round(float(stats.deuda_dinero), 2) if stats else 0.0
        deuda_envases = int(stats.deuda_envases) if stats else 0
        total_compras = round(float(stats.total_compras), 2) if stats else 0.0
        result.append(
            {
                "id": c.id,
                "codigo": c.codigo,
                "nombre": c.nombre,
                "ci_nit": c.ci_nit,
                "telefono": c.telefono,
                "direccion": c.direccion,
                "tipo_cliente": c.tipo_cliente,
                "limite_credito": c.limite_credito,
                "activo": c.activo,
                "deuda_dinero_bs": deuda_dinero,
                "deuda_envases": deuda_envases,
                "total_compras_bs": total_compras,
                "num_movimientos": int(stats.num_movimientos) if stats else 0,
            }
        )
    return result


def apply_debt_payment(
    db: Session,
    cliente: models.Cliente,
    monto_bs: float,
    metodo_pago: str,
    observacion: str | None,
    usuario_id: int | None,
) -> dict:
    pendientes = (
        db.query(models.Movimiento)
        .filter(
            models.Movimiento.cliente_id == cliente.id,
            models.Movimiento.tipo == "SALIDA",
            models.Movimiento.saldo_pendiente_bs > 0,
        )
        .order_by(models.Movimiento.fecha.asc(), models.Movimiento.id.asc())
        .all()
    )
    deuda_total = round(sum(float(m.saldo_pendiente_bs) for m in pendientes), 2)
    if deuda_total <= 0:
        raise HTTPException(status_code=409, detail="El cliente no tiene deuda de dinero pendiente.")
    if round(monto_bs, 2) > deuda_total:
        raise HTTPException(
            status_code=422,
            detail=f"El monto ({monto_bs:.2f} Bs) excede la deuda actual ({deuda_total:.2f} Bs).",
        )

    por_aplicar = round(monto_bs, 2)
    primer_mov_id = pendientes[0].id if pendientes else None
    for mov in pendientes:
        abono = min(round(float(mov.saldo_pendiente_bs), 2), por_aplicar)
        mov.monto_pagado = round(float(mov.monto_pagado) + abono, 2)
        mov.saldo_pendiente_bs = round(float(mov.saldo_pendiente_bs) - abono, 2)
        mov.estado_pago = "PAGADO" if mov.saldo_pendiente_bs <= 0 else "PARCIAL"
        por_aplicar = round(por_aplicar - abono, 2)
        if por_aplicar <= 0:
            break

    pago = models.PagoDeuda(
        cliente_id=cliente.id,
        movimiento_id=primer_mov_id,
        usuario_id=usuario_id,
        monto_bs=round(monto_bs, 2),
        metodo_pago=metodo_pago,
        observacion=observacion.strip() if observacion and observacion.strip() else None,
    )
    db.add(pago)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    return {
        "message": "Pago registrado correctamente.",
        "cliente": cliente.nombre,
        "monto_pagado_bs": round(monto_bs, 2),
        "saldo_restante_bs": round(deuda_total - monto_bs, 2),
    }


def apply_envase_return(
    db: Session,
    producto: models.Producto,
    cantidad_envases: int,
    observacion: str | None,
    *,
    cliente_obj: models.Cliente | None = None,
    cliente_nombre: str | None = None,
    usuario_id: int | None = None,
    cajas_completas: int = 0,
    canastillas_solas: int = 0,
    botellas_sueltas: int = 0,
) -> dict:
    unidades = producto.unidades_por_caja or 12
    tiene_desglose = cajas_completas > 0 or canastillas_solas > 0 or botellas_sueltas > 0
    total_botellas = (
        (cajas_completas * unidades + botellas_sueltas) if tiene_desglose else cantidad_envases
    )

    if total_botellas <= 0 and canastillas_solas <= 0:
        raise HTTPException(
            status_code=422,
            detail="Debes ingresar al menos 1 caja vacía completa, canastilla o botella devuelta.",
        )

    query = db.query(models.Movimiento).filter(
        models.Movimiento.producto_id == producto.id,
        models.Movimiento.tipo == "SALIDA",
        models.Movimiento.envases_pendientes > 0,
    )
    if cliente_obj is not None:
        query = query.filter(
            (models.Movimiento.cliente_id == cliente_obj.id)
            | (models.Movimiento.cliente == cliente_obj.nombre)
        )
        nombre_final = cliente_obj.nombre
    else:
        nombre_final = (cliente_nombre or "").strip()
        query = query.filter(models.Movimiento.cliente == nombre_final)

    ventas_pendientes = query.order_by(models.Movimiento.fecha.asc(), models.Movimiento.id.asc()).all()
    disponible = sum(v.envases_pendientes for v in ventas_pendientes)
    if total_botellas > disponible:
        raise HTTPException(
            status_code=409,
            detail=f"El cliente tiene {disponible} envases pendientes de este producto.",
        )

    por_asignar = total_botellas
    for venta in ventas_pendientes:
        asignados = min(venta.envases_pendientes, por_asignar)
        venta.envases_devuelto += asignados
        venta.envases_pendientes -= asignados
        por_asignar -= asignados
        if por_asignar == 0:
            break

    producto.envases_retornables += total_botellas
    if tiene_desglose:
        producto.canastillas_vacias += cajas_completas
        producto.canastillas_solas += canastillas_solas
        producto.botellas_sueltas += botellas_sueltas
    else:
        _sync_bodega_breakdown(producto)

    obs_final = observacion.strip() if observacion and observacion.strip() else ""
    if tiene_desglose:
        desglose_txt = f"{cajas_completas} cajas comp., {canastillas_solas} canastillas, {botellas_sueltas} botellas"
        obs_final = f"{desglose_txt} — {obs_final}" if obs_final else desglose_txt

    devolucion = models.DevolucionEnvase(
        producto_id=producto.id,
        cliente_id=cliente_obj.id if cliente_obj else None,
        usuario_id=usuario_id,
        cliente=nombre_final,
        cantidad_envases=total_botellas,
        observacion=obs_final or None,
    )
    db.add(devolucion)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    return {
        "message": "Devolución registrada correctamente.",
        "cliente": nombre_final,
        "cantidad_envases": total_botellas,
        "pendientes_restantes": disponible - total_botellas,
    }
