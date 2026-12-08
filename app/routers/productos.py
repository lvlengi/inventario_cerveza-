import base64
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app import models
from app.config import BASE_DIR
from app.database import get_db
from app.schemas import (
    CategoriaIn,
    CategoriaOut,
    ProductoCreate,
    ProductoOut,
    ProductoUpdate,
    ProveedorIn,
    ProveedorOut,
)
from app.security import get_current_user_optional, require_api_roles, require_api_user

router = APIRouter(tags=["Productos y Catálogos"])


@router.get("/productos", response_class=HTMLResponse, name="productos")
def productos_page(
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.Usuario | None = Depends(get_current_user_optional),
):
    if current_user is None:
        return RedirectResponse(url="/login", status_code=status.HTTP_303_SEE_OTHER)
    listado = (
        db.query(models.Producto)
        .options(joinedload(models.Producto.categoria), joinedload(models.Producto.proveedor))
        .order_by(models.Producto.nombre.asc())
        .all()
    )
    categorias = db.query(models.Categoria).order_by(models.Categoria.nombre.asc()).all()
    proveedores = db.query(models.Proveedor).order_by(models.Proveedor.nombre.asc()).all()
    return request.app.state.templates.TemplateResponse(
        request=request,
        name="productos.html",
        context={
            "current_user": current_user,
            "productos": listado,
            "categorias": categorias,
            "proveedores": proveedores,
        },
    )


@router.get("/catalogo", response_class=HTMLResponse, name="catalogo")
def catalogo_page(
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.Usuario | None = Depends(get_current_user_optional),
):
    if current_user is None:
        return RedirectResponse(url="/login", status_code=status.HTTP_303_SEE_OTHER)
    listado = (
        db.query(models.Producto)
        .options(joinedload(models.Producto.categoria), joinedload(models.Producto.proveedor))
        .order_by(models.Producto.nombre.asc())
        .all()
    )
    return request.app.state.templates.TemplateResponse(
        request=request,
        name="catalogo.html",
        context={
            "current_user": current_user,
            "productos": listado,
        },
    )


@router.get("/api/productos", response_model=list[ProductoOut])
def listar_productos(
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_user),
):
    return (
        db.query(models.Producto)
        .options(joinedload(models.Producto.categoria), joinedload(models.Producto.proveedor))
        .order_by(models.Producto.nombre.asc())
        .all()
    )


@router.get("/api/productos/{producto_id}", response_model=ProductoOut)
def obtener_producto(
    producto_id: int,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_user),
):
    producto = (
        db.query(models.Producto)
        .options(joinedload(models.Producto.categoria), joinedload(models.Producto.proveedor))
        .filter(models.Producto.id == producto_id)
        .first()
    )
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    return producto


def _save_product_image(imagen_base64: str | None) -> str | None:
    if not imagen_base64 or ";base64," not in imagen_base64:
        return None
    header, b64_data = imagen_base64.split(";base64,", 1)
    ext = "png"
    if "jpeg" in header or "jpg" in header:
        ext = "jpg"
    elif "webp" in header:
        ext = "webp"
    uploads_dir = BASE_DIR / "static" / "uploads" / "productos"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{ext}"
    (uploads_dir / filename).write_bytes(base64.b64decode(b64_data))
    return f"/static/uploads/productos/{filename}"


def _sync_envases_counts(data: dict) -> dict:
    unidades = data.get("unidades_por_caja") or 0
    canastillas = data.get("canastillas_vacias") or 0
    sueltas = data.get("botellas_sueltas") or 0
    envases = data.get("envases_retornables") or 0
    if canastillas > 0 or sueltas > 0:
        data["envases_retornables"] = canastillas * unidades + sueltas
    elif envases > 0 and unidades > 0:
        data["canastillas_vacias"] = envases // unidades
        data["botellas_sueltas"] = envases % unidades
    return data


@router.post("/api/productos", response_model=ProductoOut, status_code=status.HTTP_201_CREATED)
def crear_producto(
    datos: ProductoCreate,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    if db.query(models.Producto).filter(models.Producto.codigo == datos.codigo).first():
        raise HTTPException(status_code=409, detail="Ya existe un producto con ese código.")
    payload = datos.model_dump()
    imagen_b64 = payload.pop("imagen_base64", None)
    saved_url = _save_product_image(imagen_b64)
    if saved_url:
        payload["imagen_url"] = saved_url
    producto = models.Producto(**_sync_envases_counts(payload))
    db.add(producto)
    try:
        db.commit()
        db.refresh(producto)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ya existe un producto con ese código.") from exc
    return obtener_producto(producto.id, db, _user)


@router.put("/api/productos/{producto_id}", response_model=ProductoOut)
def actualizar_producto(
    producto_id: int,
    datos: ProductoUpdate,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    producto = db.get(models.Producto, producto_id)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    codigo_existente = (
        db.query(models.Producto)
        .filter(models.Producto.codigo == datos.codigo, models.Producto.id != producto_id)
        .first()
    )
    if codigo_existente:
        raise HTTPException(status_code=409, detail="Ya existe un producto con ese código.")
    payload = datos.model_dump()
    imagen_b64 = payload.pop("imagen_base64", None)
    saved_url = _save_product_image(imagen_b64)
    if saved_url:
        payload["imagen_url"] = saved_url
    elif not payload.get("imagen_url") and producto.imagen_url:
        payload["imagen_url"] = producto.imagen_url
    for campo, valor in _sync_envases_counts(payload).items():
        setattr(producto, campo, valor)
    try:
        db.commit()
        db.refresh(producto)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ya existe un producto con ese código.") from exc
    return obtener_producto(producto.id, db, _user)


@router.delete("/api/productos/{producto_id}")
def eliminar_producto(
    producto_id: int,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin")),
):
    producto = db.get(models.Producto, producto_id)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    pendiente = (
        db.query(func.coalesce(func.sum(models.Movimiento.envases_pendientes), 0))
        .filter(
            models.Movimiento.producto_id == producto_id,
            models.Movimiento.envases_pendientes > 0,
        )
        .scalar()
    )
    if pendiente:
        raise HTTPException(
            status_code=409,
            detail="No se puede eliminar: todavía hay envases de este producto pendientes de devolución.",
        )
    db.delete(producto)
    db.commit()
    return {"message": "Producto eliminado correctamente."}


@router.get("/api/categorias", response_model=list[CategoriaOut])
def listar_categorias(
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_user),
):
    return db.query(models.Categoria).order_by(models.Categoria.nombre.asc()).all()


@router.post("/api/categorias", response_model=CategoriaOut, status_code=status.HTTP_201_CREATED)
def crear_categoria(
    datos: CategoriaIn,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    if db.query(models.Categoria).filter(models.Categoria.nombre == datos.nombre).first():
        raise HTTPException(status_code=409, detail="Ya existe esa categoría.")
    cat = models.Categoria(**datos.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.delete("/api/categorias/{categoria_id}")
def eliminar_categoria(
    categoria_id: int,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    cat = db.get(models.Categoria, categoria_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="Categoría no encontrada.")
    db.delete(cat)
    db.commit()
    return {"message": "Categoría eliminada."}


@router.get("/api/proveedores", response_model=list[ProveedorOut])
def listar_proveedores(
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_user),
):
    return db.query(models.Proveedor).order_by(models.Proveedor.nombre.asc()).all()


@router.post("/api/proveedores", response_model=ProveedorOut, status_code=status.HTTP_201_CREATED)
def crear_proveedor(
    datos: ProveedorIn,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    if db.query(models.Proveedor).filter(models.Proveedor.nombre == datos.nombre).first():
        raise HTTPException(status_code=409, detail="Ya existe ese proveedor.")
    prov = models.Proveedor(**datos.model_dump())
    db.add(prov)
    db.commit()
    db.refresh(prov)
    return prov


@router.delete("/api/proveedores/{proveedor_id}")
def eliminar_proveedor(
    proveedor_id: int,
    db: Session = Depends(get_db),
    _user: models.Usuario = Depends(require_api_roles("admin", "almacenero")),
):
    prov = db.get(models.Proveedor, proveedor_id)
    if prov is None:
        raise HTTPException(status_code=404, detail="Proveedor no encontrado.")
    db.delete(prov)
    db.commit()
    return {"message": "Proveedor eliminado."}
