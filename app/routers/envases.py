from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app import models
from app.database import get_db
from app.schemas import CobroEnvaseCreate, DevolucionCreate, EnvaseBodegaUpdate
from app.security import get_current_user_optional, require_api_roles, require_api_user
from app.services import apply_envase_return

PRECIO_CANASTILLA_BS = 50.0
PRECIO_BOTELLA_BS = 3.0

router = APIRouter(tags=["Envases Retornables"])


@router.get("/envases", response_class=HTMLResponse, name="envases")
def envases_page(
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.Usuario | None = Depends(get_current_user_optional),
):
    if current_user is None:
        return RedirectResponse(url="/login", status_code=status.HTTP_303_SEE_OTHER)

    productos_envases = db.query(models.Producto).order_by(models.Producto.nombre.asc()).all()
    total_cajas_vacias_completas = sum(p.canastillas_vacias for p in productos_envases)
    total_canastillas_solas = sum(p.canastillas_solas for p in productos_envases)
    total_botellas_sueltas = sum(p.botellas_sueltas for p in productos_envases)

    envases_prestados = (
        db.query(func.coalesce(func.sum(models.Movimiento.envases_pendientes), 0)).scalar() or 0
    )

    pendientes = (
        db.query(
            models.Movimiento.cliente.label("cliente"),
            models.Movimiento.cliente_id.label("cliente_id"),
            models.Movimiento.producto_id.label("producto_id"),
            models.Producto.nombre.label("producto"),
            models.Producto.unidades_por_caja.label("unidades_por_caja"),
            func.sum(models.Movimiento.envases_entregados).label("entregados"),
            func.sum(models.Movimiento.envases_devuelto).label("devueltos"),
            func.sum(models.Movimiento.envases_pendientes).label("pendientes"),
        )
        .join(models.Producto, models.Producto.id == models.Movimiento.producto_id)
        .filter(models.Movimiento.envases_pendientes > 0)
        .group_by(
            models.Movimiento.cliente,
            models.Movimiento.cliente_id,
            models.Movimiento.producto_id,
            models.Producto.nombre,
            models.Producto.unidades_por_caja,
        )
        .order_by(models.Movimiento.cliente, models.Producto.nombre)
        .all()
    )

    devoluciones = (
        db.query(models.DevolucionEnvase)
        .options(joinedload(models.DevolucionEnvase.producto), joinedload(models.DevolucionEnvase.usuario))
        .order_by(models.DevolucionEnvase.fecha.desc(), models.DevolucionEnvase.id.desc())
        .limit(15)
        .all()
    )

    return request.app.state.templates.TemplateResponse(
        request=request,
        name="envases.html",
        context={
            "current_user": current_user,
            "productos_envases": productos_envases,
            "total_cajas_vacias_completas": total_cajas_vacias_completas,
            "total_canastillas_solas": total_canastillas_solas,
            "total_botellas_sueltas": total_botellas_sueltas,
            "envases_prestados": envases_prestados,
            "pendientes": pendientes,
            "devoluciones": devoluciones,
            "precio_canastilla_bs": PRECIO_CANASTILLA_BS,
            "precio_botella_bs": PRECIO_BOTELLA_BS,
        },
    )


@router.put("/api/productos/{producto_id}/envases-bodega")
def actualizar_envases_bodega(
    producto_id: int,
    datos: EnvaseBodegaUpdate,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    producto = db.get(models.Producto, producto_id)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    producto.canastillas_vacias = datos.cajas_vacias_completas
    producto.canastillas_solas = datos.canastillas_solas
    producto.botellas_sueltas = datos.botellas_sueltas
    unidades = producto.unidades_por_caja or 12
    producto.envases_retornables = (datos.cajas_vacias_completas * unidades) + datos.botellas_sueltas
    db.commit()
    return {"message": "Stock de envases en bodega actualizado correctamente."}


@router.get("/api/envases/pendientes")
def listar_envases_pendientes(
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_user),
):
    rows = (
        db.query(
            models.Movimiento.cliente.label("cliente"),
            models.Movimiento.cliente_id.label("cliente_id"),
            models.Movimiento.producto_id.label("producto_id"),
            models.Producto.nombre.label("producto"),
            models.Producto.unidades_por_caja.label("unidades_por_caja"),
            func.sum(models.Movimiento.envases_pendientes).label("cantidad"),
        )
        .join(models.Producto, models.Producto.id == models.Movimiento.producto_id)
        .filter(models.Movimiento.envases_pendientes > 0)
        .group_by(
            models.Movimiento.cliente,
            models.Movimiento.cliente_id,
            models.Movimiento.producto_id,
            models.Producto.nombre,
            models.Producto.unidades_por_caja,
        )
        .order_by(models.Movimiento.cliente, models.Producto.nombre)
        .all()
    )
    return [
        {
            "cliente": row.cliente,
            "cliente_id": row.cliente_id,
            "producto_id": row.producto_id,
            "producto": row.producto,
            "unidades_por_caja": row.unidades_por_caja or 12,
            "cantidad": row.cantidad,
        }
        for row in rows
    ]


@router.post("/api/devoluciones")
def registrar_devolucion(
    datos: DevolucionCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_api_roles("admin", "almacenero", "vendedor")),
):
    producto = db.get(models.Producto, datos.producto_id)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    cliente_obj = None
    if datos.cliente_id is not None:
        cliente_obj = db.get(models.Cliente, datos.cliente_id)
        if cliente_obj is None:
            raise HTTPException(status_code=404, detail="Cliente no encontrado.")
    elif not (datos.cliente and datos.cliente.strip()):
        raise HTTPException(status_code=422, detail="El cliente es obligatorio.")

    return apply_envase_return(
        db=db,
        producto=producto,
        cantidad_envases=datos.cantidad_envases,
        observacion=datos.observacion,
        cliente_obj=cliente_obj,
        cliente_nombre=datos.cliente,
        usuario_id=current_user.id,
        cajas_completas=datos.cajas_completas,
        canastillas_solas=datos.canastillas_solas,
        botellas_sueltas=datos.botellas_sueltas,
    )


@router.post("/api/envases/cobrar")
def cobrar_envases_perdidos(
    datos: CobroEnvaseCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(require_api_roles("admin", "almacenero", "vendedor")),
):
    if datos.cantidad_canastillas == 0 and datos.cantidad_botellas == 0:
        raise HTTPException(
            status_code=422,
            detail="Debes indicar al menos 1 canastilla (50 Bs) o 1 botella (3 Bs) para cobrar.",
        )

    producto = db.get(models.Producto, datos.producto_id)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    cliente_obj = None
    if datos.cliente_id is not None:
        cliente_obj = db.get(models.Cliente, datos.cliente_id)
        if cliente_obj is None:
            raise HTTPException(status_code=404, detail="Cliente no encontrado.")
        nombre_final = cliente_obj.nombre
    else:
        nombre_final = (datos.cliente or "").strip()
        if not nombre_final:
            raise HTTPException(status_code=422, detail="El cliente es obligatorio.")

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
    else:
        query = query.filter(models.Movimiento.cliente == nombre_final)

    ventas_pendientes = query.order_by(models.Movimiento.fecha.asc(), models.Movimiento.id.asc()).all()
    disponible = sum(v.envases_pendientes for v in ventas_pendientes)
    if disponible <= 0:
        raise HTTPException(status_code=409, detail="El cliente no tiene envases pendientes de este producto.")

    unidades_caja = producto.unidades_por_caja or 12
    # Si solo cobra canastilla (50 Bs) sin botellas, o canastilla + botellas (ej. 12*3 = 36 Bs)
    a_saldar = datos.cantidad_botellas if datos.cantidad_botellas > 0 else min(disponible, datos.cantidad_canastillas * unidades_caja)
    a_saldar = min(disponible, a_saldar)

    por_asignar = a_saldar
    primer_mov_id = ventas_pendientes[0].id
    for venta in ventas_pendientes:
        asignados = min(venta.envases_pendientes, por_asignar)
        venta.envases_devuelto += asignados
        venta.envases_pendientes -= asignados
        por_asignar -= asignados
        if por_asignar == 0:
            break

    total_bs = round(
        datos.cantidad_canastillas * PRECIO_CANASTILLA_BS + datos.cantidad_botellas * PRECIO_BOTELLA_BS,
        2,
    )
    detalle = (
        f"Cobro envases: {datos.cantidad_canastillas} canastilla(s) x {PRECIO_CANASTILLA_BS:.0f} Bs + "
        f"{datos.cantidad_botellas} botella(s) x {PRECIO_BOTELLA_BS:.0f} Bs = {total_bs:.2f} Bs"
    )
    if datos.observacion and datos.observacion.strip():
        detalle = f"{detalle} ({datos.observacion.strip()})"

    if cliente_obj is not None:
        db.add(
            models.PagoDeuda(
                cliente_id=cliente_obj.id,
                movimiento_id=primer_mov_id,
                usuario_id=current_user.id,
                monto_bs=total_bs,
                metodo_pago=datos.metodo_pago,
                observacion=detalle,
            )
        )

    db.add(
        models.DevolucionEnvase(
            producto_id=producto.id,
            cliente_id=cliente_obj.id if cliente_obj else None,
            usuario_id=current_user.id,
            cliente=nombre_final,
            cantidad_envases=a_saldar,
            observacion=detalle,
        )
    )

    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    return {
        "message": f"Cobro registrado por {total_bs:.2f} Bs.",
        "total_bs": total_bs,
        "pendientes_restantes": disponible - a_saldar,
    }
