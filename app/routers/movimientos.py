from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app import models
from app.database import get_db
from app.schemas import IngresoCreate, MovimientoCreate, MovimientoOut, VentaCreate
from app.security import get_current_user_optional, require_api_roles
from app.services import record_movement, resolve_sale_unit_price

router = APIRouter(tags=["Movimientos, Ingresos y Ventas"])


@router.get("/movimientos", response_class=HTMLResponse, name="movimientos")
def movimientos_page(
    request: Request,
    desde: str | None = Query(default=None),
    hasta: str | None = Query(default=None),
    tipo: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: models.Usuario | None = Depends(get_current_user_optional),
):
    if current_user is None:
        return RedirectResponse(url="/login", status_code=status.HTTP_303_SEE_OTHER)

    query = db.query(models.Movimiento).options(
        joinedload(models.Movimiento.producto),
        joinedload(models.Movimiento.usuario),
        joinedload(models.Movimiento.cliente_rel),
        joinedload(models.Movimiento.proveedor),
    )

    if desde:
        try:
            dt_desde = datetime.strptime(desde, "%Y-%m-%d")
            query = query.filter(models.Movimiento.fecha >= dt_desde)
        except ValueError:
            pass
    if hasta:
        try:
            dt_hasta = datetime.strptime(hasta, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
            query = query.filter(models.Movimiento.fecha <= dt_hasta)
        except ValueError:
            pass
    if tipo in ("ENTRADA", "SALIDA"):
        query = query.filter(models.Movimiento.tipo == tipo)

    movimientos = query.order_by(models.Movimiento.fecha.desc(), models.Movimiento.id.desc()).limit(100).all()

    return request.app.state.templates.TemplateResponse(
        request=request,
        name="movimientos.html",
        context={
            "current_user": current_user,
            "movimientos": movimientos,
            "desde": desde or "",
            "hasta": hasta or "",
            "tipo": tipo or "",
        },
    )


@router.post("/api/ingresos", response_model=MovimientoOut, status_code=status.HTTP_201_CREATED)
def registrar_ingreso(
    datos: IngresoCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    producto = db.get(models.Producto, datos.producto_id)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    proveedor = None
    if datos.proveedor_id is not None:
        proveedor = db.get(models.Proveedor, datos.proveedor_id)
        if proveedor is None:
            raise HTTPException(status_code=404, detail="Proveedor no encontrado.")
    return record_movement(
        db,
        producto,
        "ENTRADA",
        datos.cantidad_cajas,
        datos.observacion,
        usuario_id=current_user.id,
        proveedor_obj=proveedor,
        numero_factura=datos.numero_factura,
        precio_compra=datos.precio_compra,
        fecha_mov=datos.fecha,
        estado_pago_in=datos.estado_pago,
        monto_pagado=datos.monto_pagado,
        estado_cajas_in=datos.estado_cajas,
        cajas_entregadas_in=datos.cajas_entregadas,
    )


@router.post("/api/ventas", response_model=MovimientoOut, status_code=status.HTTP_201_CREATED)
def registrar_venta(
    datos: VentaCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_api_roles("admin", "vendedor")),
):
    producto = db.query(models.Producto).filter(models.Producto.id == datos.producto_id).first()
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    cliente_obj = None
    cliente_nombre = (datos.cliente or "").strip() or None
    if datos.cliente_id is not None:
        cliente_obj = db.get(models.Cliente, datos.cliente_id)
        if cliente_obj is None:
            raise HTTPException(status_code=404, detail="Cliente no encontrado.")
        cliente_nombre = cliente_obj.nombre
    elif not cliente_nombre:
        raise HTTPException(status_code=422, detail="Debes seleccionar o ingresar un cliente.")

    unidades_efectivas = producto.unidades_por_caja
    if unidades_efectivas <= 0 and datos.estado_cajas in ("DEBE", "A_CUENTA"):
        unidades_efectivas = 1
    envases_entregados = datos.cantidad_cajas * unidades_efectivas
    if datos.estado_cajas == "CANCELADO":
        envases_devueltos = envases_entregados
    elif datos.estado_cajas == "DEBE":
        envases_devueltos = 0
    else:
        envases_devueltos = datos.envases_devueltos

    if envases_devueltos > envases_entregados:
        raise HTTPException(
            status_code=422,
            detail=f"No se pueden devolver más envases que los entregados ({envases_entregados}).",
        )

    precio_efectivo = resolve_sale_unit_price(producto, datos.cantidad_cajas, datos.precio_unitario)
    total_bs = round(datos.cantidad_cajas * precio_efectivo, 2)
    if datos.estado_pago == "DEBE":
        pagado = 0.0
    elif datos.estado_pago in ("CANCELADO", "PAGADO") and datos.monto_pagado is None:
        pagado = total_bs
    else:
        pagado = total_bs if datos.monto_pagado is None else round(float(datos.monto_pagado), 2)
    nuevo_saldo = round(total_bs - pagado, 2)

    if nuevo_saldo > 0:
        if cliente_obj is None:
            raise HTTPException(
                status_code=422,
                detail="Para registrar una venta a crédito o fiado debes seleccionar un cliente registrado.",
            )
        deuda_actual = float(
            db.query(func.coalesce(func.sum(models.Movimiento.saldo_pendiente_bs), 0.0))
            .filter(models.Movimiento.cliente_id == cliente_obj.id)
            .scalar()
            or 0.0
        )
        if deuda_actual + nuevo_saldo > float(cliente_obj.limite_credito):
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Límite de crédito excedido para {cliente_obj.nombre}. "
                    f"Deuda actual: {deuda_actual:.2f} Bs, Límite: {cliente_obj.limite_credito:.2f} Bs."
                ),
            )

    return record_movement(
        db,
        producto,
        "SALIDA",
        datos.cantidad_cajas,
        datos.observacion,
        cliente_obj=cliente_obj,
        cliente_nombre=cliente_nombre,
        usuario_id=current_user.id,
        precio_unitario_in=precio_efectivo,
        estado_pago_in=datos.estado_pago or "CANCELADO",
        monto_pagado=pagado,
        envases_entregados=envases_entregados,
        envases_devuelto=envases_devueltos,
    )


@router.post("/api/movimientos", response_model=MovimientoOut, status_code=status.HTTP_201_CREATED)
def registrar_movimiento_legacy(
    datos: MovimientoCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    if datos.tipo != "ENTRADA":
        raise HTTPException(
            status_code=400,
            detail="Las salidas deben registrarse como venta para controlar el cliente y sus envases.",
        )
    return registrar_ingreso(
        IngresoCreate(
            producto_id=datos.producto_id,
            cantidad_cajas=datos.cantidad_cajas,
            observacion=datos.observacion,
        ),
        db,
        current_user,
    )
