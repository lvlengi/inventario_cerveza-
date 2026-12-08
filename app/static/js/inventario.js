(() => {
  "use strict";

  const jsonHeaders = { "Content-Type": "application/json" };

  async function requestJson(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { ...jsonHeaders, ...(options.headers || {}) },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = payload.detail;
      const message = Array.isArray(detail)
        ? detail.map((error) => error.msg).join("\n")
        : detail || "No fue posible completar la operación.";
      throw new Error(message);
    }
    return payload;
  }

  function showError(error) {
    Swal.fire({
      icon: "error",
      title: "No se pudo completar",
      text: error.message || "Ocurrió un error inesperado.",
    });
  }

  function valueOrDefault(value, fallback) {
    return value === undefined || value === null ? fallback : value;
  }

  function escapeAttribute(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function buildOptions(items, selectedId, emptyLabel = "— Sin asignar —") {
    const emptyOpt = `<option value="">${emptyLabel}</option>`;
    const opts = items.map(
      (item) =>
        `<option value="${item.id}" ${Number(selectedId) === item.id ? "selected" : ""}>${escapeAttribute(item.nombre)}</option>`
    );
    return [emptyOpt, ...opts].join("");
  }

  // ==================== PRODUCTOS Y CATÁLOGOS ====================
  function productFields(product = {}, categorias = [], proveedores = []) {
    const tipos = ["Retornable con Canastilla", "Lata", "Botella Descartable", "Barril / Chop"];
    const tipoOpts = tipos
      .map(
        (t) =>
          `<option value="${t}" ${(product.tipo_envase || "Retornable con Canastilla") === t ? "selected" : ""}>${t}</option>`
      )
      .join("");
    const previewHtml = product.imagen_url
      ? `<img id="swal-foto-preview" src="${escapeAttribute(product.imagen_url)}" style="max-height:70px;border-radius:6px;border:1px solid #dee2e6;margin-top:6px;">`
      : `<img id="swal-foto-preview" style="display:none;max-height:70px;border-radius:6px;border:1px solid #dee2e6;margin-top:6px;">`;

    return `
      <div class="swal-form-grid">
        <label>Código
          <input id="swal-codigo" class="swal2-input" maxlength="50" value="${escapeAttribute(product.codigo)}" required>
        </label>
        <label>Nombre
          <input id="swal-nombre" class="swal2-input" maxlength="150" value="${escapeAttribute(product.nombre)}" required>
        </label>
        <label>Marca
          <input id="swal-marca" class="swal2-input" maxlength="100" value="${escapeAttribute(product.marca)}" required>
        </label>
        <label>Tipo de envase
          <select id="swal-tipo-envase" class="swal2-select">${tipoOpts}</select>
        </label>
        <label>Presentación
          <input id="swal-presentacion" class="swal2-input" maxlength="120" placeholder="Caja x 12 / Pack x 24" value="${escapeAttribute(product.presentacion)}" required>
        </label>
        <label>Contenido (ml)
          <input id="swal-ml" class="swal2-input" type="number" min="0" step="1" placeholder="620" value="${valueOrDefault(product.contenido_ml, 620)}" required>
        </label>
        <label>¿Usa canastilla?
          <select id="swal-usa-canastilla" class="swal2-select">
            <option value="true" ${product.usa_canastilla !== false ? "selected" : ""}>Sí (con canastilla)</option>
            <option value="false" ${product.usa_canastilla === false ? "selected" : ""}>No (lata / descartable)</option>
          </select>
        </label>
        <label>Unidades por caja / pack
          <input id="swal-unidades-caja" class="swal2-input" type="number" min="0" step="1" value="${valueOrDefault(product.unidades_por_caja, 12)}" required>
        </label>
        <label>Categoría
          <select id="swal-categoria" class="swal2-select">${buildOptions(categorias, product.categoria_id)}</select>
        </label>
        <label>Proveedor
          <select id="swal-proveedor" class="swal2-select">${buildOptions(proveedores, product.proveedor_id)}</select>
        </label>
        <label>Precio compra proveedor / caja (Bs)
          <input id="swal-precio-compra" class="swal2-input" type="number" min="0" step="0.01" value="${valueOrDefault(product.precio_compra_caja, 0)}" required>
        </label>
        <label>Precio venta final / caja (Bs)
          <input id="swal-precio" class="swal2-input" type="number" min="0" step="0.01" value="${valueOrDefault(product.precio_caja, 0)}" required>
        </label>
        <label>Cantidad mínima mayorista (cajas)
          <input id="swal-cant-may" class="swal2-input" type="number" min="1" step="1" value="${valueOrDefault(product.cantidad_mayorista, 10)}" required>
        </label>
        <label>Precio mayorista / caja (Bs, 0 = igual)
          <input id="swal-precio-may" class="swal2-input" type="number" min="0" step="0.01" value="${valueOrDefault(product.precio_mayorista_caja, 0)}" required>
        </label>
        <label>Stock con líquido (cajas completas)
          <input id="swal-stock" class="swal2-input" type="number" min="0" step="1" value="${valueOrDefault(product.stock_cajas, 0)}" required>
        </label>
        <label>Stock mínimo (alerta)
          <input id="swal-minimo" class="swal2-input" type="number" min="0" step="1" value="${valueOrDefault(product.stock_minimo, 10)}" required>
        </label>
        <label>Cajas vacías completas
          <input id="swal-canastillas" class="swal2-input" type="number" min="0" step="1" value="${valueOrDefault(product.canastillas_vacias, 0)}" required>
        </label>
        <label>Canastillas solas
          <input id="swal-canastillas-solas" class="swal2-input" type="number" min="0" step="1" value="${valueOrDefault(product.canastillas_solas, 0)}" required>
        </label>
        <label class="full-width">Botellas sin canastilla
          <input id="swal-sueltas" class="swal2-input" type="number" min="0" step="1" value="${valueOrDefault(product.botellas_sueltas, 0)}" required>
        </label>
        <label class="full-width">Foto del producto (opcional)
          <input id="swal-foto" class="form-control-file mt-1" type="file" accept="image/*">
          ${previewHtml}
        </label>
      </div>`;
  }

  let pendingFotoBase64 = null;

  function readProductForm(existingProduct = null) {
    const catVal = document.getElementById("swal-categoria").value;
    const provVal = document.getElementById("swal-proveedor").value;
    const canastillas = Number(document.getElementById("swal-canastillas").value || 0);
    const canastillasSolas = Number(document.getElementById("swal-canastillas-solas").value || 0);
    const sueltas = Number(document.getElementById("swal-sueltas").value || 0);
    const unidades = Number(document.getElementById("swal-unidades-caja").value || 0);
    return {
      codigo: document.getElementById("swal-codigo").value.trim(),
      nombre: document.getElementById("swal-nombre").value.trim(),
      marca: document.getElementById("swal-marca").value.trim(),
      tipo_envase: document.getElementById("swal-tipo-envase").value,
      presentacion: document.getElementById("swal-presentacion").value.trim(),
      contenido_ml: Number(document.getElementById("swal-ml").value || 0),
      usa_canastilla: document.getElementById("swal-usa-canastilla").value === "true",
      imagen_url: existingProduct?.imagen_url || null,
      imagen_base64: pendingFotoBase64,
      categoria_id: catVal ? Number(catVal) : null,
      proveedor_id: provVal ? Number(provVal) : null,
      precio_compra_caja: Number(document.getElementById("swal-precio-compra").value || 0),
      precio_caja: Number(document.getElementById("swal-precio").value),
      cantidad_mayorista: Number(document.getElementById("swal-cant-may").value || 10),
      precio_mayorista_caja: Number(document.getElementById("swal-precio-may").value || 0),
      stock_cajas: Number(document.getElementById("swal-stock").value),
      stock_minimo: Number(document.getElementById("swal-minimo").value),
      canastillas_vacias: canastillas,
      canastillas_solas: canastillasSolas,
      botellas_sueltas: sueltas,
      envases_retornables: canastillas * unidades + sueltas,
      unidades_por_caja: unidades,
    };
  }

  async function openProductForm(product = null) {
    pendingFotoBase64 = null;
    const [categorias, proveedores] = await Promise.all([
      requestJson("/api/categorias"),
      requestJson("/api/proveedores"),
    ]);
    const result = await Swal.fire({
      title: product ? "Editar producto" : "Registrar producto",
      html: productFields(product || {}, categorias, proveedores),
      width: 780,
      focusConfirm: false,
      didOpen: () => {
        const tipoEl = document.getElementById("swal-tipo-envase");
        const canEl = document.getElementById("swal-usa-canastilla");
        const fotoEl = document.getElementById("swal-foto");
        const previewEl = document.getElementById("swal-foto-preview");
        tipoEl.addEventListener("change", () => {
          canEl.value = tipoEl.value === "Retornable con Canastilla" ? "true" : "false";
        });
        fotoEl.addEventListener("change", () => {
          const file = fotoEl.files?.[0];
          if (!file) {
            pendingFotoBase64 = null;
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            pendingFotoBase64 = reader.result;
            previewEl.src = reader.result;
            previewEl.style.display = "inline-block";
          };
          reader.readAsDataURL(file);
        });
      },
      showCancelButton: true,
      confirmButtonText: product ? "Guardar cambios" : "Registrar producto",
      cancelButtonText: "Cancelar",
      preConfirm: () => {
        const values = readProductForm(product || null);
        if (!values.codigo || !values.nombre || !values.marca || !values.presentacion) {
          Swal.showValidationMessage("Completa código, nombre, marca y presentación.");
          return false;
        }
        return values;
      },
    });
    if (!result.isConfirmed) return;

    try {
      const url = product ? `/api/productos/${product.id}` : "/api/productos";
      const method = product ? "PUT" : "POST";
      await requestJson(url, { method, body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Producto guardado correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  async function openCatalogsModal() {
    try {
      const [categorias, proveedores] = await Promise.all([
        requestJson("/api/categorias"),
        requestJson("/api/proveedores"),
      ]);
      const catList = categorias
        .map(
          (c) =>
            `<div class="d-flex justify-content-between align-items-center border-bottom py-1">
              <span><strong>${escapeAttribute(c.nombre)}</strong>${c.descripcion ? ` <small class="text-muted">(${escapeAttribute(c.descripcion)})</small>` : ""}</span>
              <button type="button" class="btn btn-danger btn-xs" data-del-cat="${c.id}" title="Eliminar categoría"><i class="fas fa-trash"></i></button>
            </div>`
        )
        .join("");
      const provList = proveedores
        .map(
          (p) =>
            `<div class="d-flex justify-content-between align-items-center border-bottom py-1">
              <span><strong>${escapeAttribute(p.nombre)}</strong>${p.telefono ? ` <small class="text-muted">(${escapeAttribute(p.telefono)})</small>` : ""}</span>
              <button type="button" class="btn btn-danger btn-xs" data-del-prov="${p.id}" title="Eliminar proveedor"><i class="fas fa-trash"></i></button>
            </div>`
        )
        .join("");

      const choice = await Swal.fire({
        title: "Categorías y Proveedores",
        width: 640,
        html: `
          <div class="text-left">
            <p class="mb-1"><strong>Categorías actuales (${categorias.length}):</strong></p>
            <div style="max-height:140px;overflow:auto;" class="mb-2">${catList || '<small class="text-muted">Ninguna</small>'}</div>
            <p class="mb-1"><strong>Proveedores actuales (${proveedores.length}):</strong></p>
            <div style="max-height:140px;overflow:auto;" class="mb-2">${provList || '<small class="text-muted">Ninguno</small>'}</div>
            <hr>
            <label>¿Qué deseas agregar?</label>
            <select id="cat-tipo" class="swal2-select">
              <option value="categoria">Nueva Categoría</option>
              <option value="proveedor">Nuevo Proveedor</option>
            </select>
            <input id="cat-nombre" class="swal2-input" placeholder="Nombre" required>
            <input id="cat-extra" class="swal2-input" placeholder="Descripción (cat.) o Teléfono (prov.)">
          </div>`,
        didOpen: (popup) => {
          popup.querySelectorAll("button[data-del-cat]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              try {
                await requestJson(`/api/categorias/${btn.dataset.delCat}`, { method: "DELETE" });
                Swal.close();
                openCatalogsModal();
              } catch (err) {
                showError(err);
              }
            });
          });
          popup.querySelectorAll("button[data-del-prov]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              try {
                await requestJson(`/api/proveedores/${btn.dataset.delProv}`, { method: "DELETE" });
                Swal.close();
                openCatalogsModal();
              } catch (err) {
                showError(err);
              }
            });
          });
        },
        showCancelButton: true,
        confirmButtonText: "Guardar",
        cancelButtonText: "Cerrar",
        preConfirm: () => {
          const tipo = document.getElementById("cat-tipo").value;
          const nombre = document.getElementById("cat-nombre").value.trim();
          const extra = document.getElementById("cat-extra").value.trim();
          if (!nombre) {
            Swal.showValidationMessage("Ingresa un nombre.");
            return false;
          }
          return { tipo, nombre, extra };
        },
      });
      if (!choice.isConfirmed) return;
      if (choice.value.tipo === "categoria") {
        await requestJson("/api/categorias", {
          method: "POST",
          body: JSON.stringify({ nombre: choice.value.nombre, descripcion: choice.value.extra || null }),
        });
      } else {
        await requestJson("/api/proveedores", {
          method: "POST",
          body: JSON.stringify({ nombre: choice.value.nombre, telefono: choice.value.extra || null }),
        });
      }
      await Swal.fire("Listo", "Catálogo actualizado.", "success");
    } catch (error) {
      showError(error);
    }
  }

  // ==================== INGRESOS, VENTAS Y DEVOLUCIONES ====================
  async function openIngresoForm(selectedId = null) {
    try {
      const [products, proveedores] = await Promise.all([
        requestJson("/api/productos"),
        requestJson("/api/proveedores"),
      ]);
      if (!products.length) {
        Swal.fire("Sin productos", "Primero registra al menos un producto.", "info");
        return;
      }
      const options = products
        .map(
          (p) =>
            `<option value="${p.id}" data-precio="${p.precio_compra_caja > 0 ? p.precio_compra_caja : p.precio_caja}" ${Number(selectedId) === p.id ? "selected" : ""}>${escapeAttribute(p.nombre)} (Stock: ${p.stock_cajas} cajas)</option>`
        )
        .join("");
      const provOptions = proveedores
        .map((pr) => `<option value="${pr.id}">${escapeAttribute(pr.nombre)}</option>`)
        .join("");
      const today = new Date().toISOString().slice(0, 10);

      const result = await Swal.fire({
        title: "Facturar / Ingreso de Proveedor",
        width: 720,
        html: `
          <div class="swal-form-grid">
            <label>Proveedor (CBN u otro)
              <select id="swal-ing-prov" class="swal2-select">
                <option value="">— Seleccionar proveedor —</option>
                ${provOptions}
              </select>
            </label>
            <label>N° Factura / Nota
              <input id="swal-ing-fact" class="swal2-input" placeholder="Ej: FAC-00123">
            </label>
            <label class="full-width">Producto
              <select id="swal-ing-prod" class="swal2-select">${options}</select>
            </label>
            <label>Cantidad de cajas
              <input id="swal-ing-cant" class="swal2-input" type="number" min="1" step="1" value="1">
            </label>
            <label>Precio de compra / caja (Bs)
              <input id="swal-ing-precio" class="swal2-input" type="number" min="0" step="0.01" value="0">
            </label>
            <label>Total compra (Bs)
              <input id="swal-ing-total" class="swal2-input" type="text" readonly>
            </label>
            <label>Fecha de compra
              <input id="swal-ing-fecha" class="swal2-input" type="date" value="${today}">
            </label>
            <label>Estado del dinero
              <select id="swal-ing-pago-est" class="swal2-select">
                <option value="CANCELADO">Cancelado (pagado todo)</option>
                <option value="A_CUENTA">A cuenta (pago parcial)</option>
                <option value="PRESTADO">Prestado / Crédito (deuda total)</option>
              </select>
            </label>
            <label id="wrap-ing-monto">Monto pagado a cuenta (Bs)
              <input id="swal-ing-monto" class="swal2-input" type="number" min="0" step="0.01" value="0">
            </label>
            <label>Estado de cajas / envases
              <select id="swal-ing-cajas-est" class="swal2-select">
                <option value="CANCELADO">Cancelado (entregadas todas)</option>
                <option value="A_CUENTA">A cuenta (entregadas parcial)</option>
                <option value="PRESTADO">Prestado (cajas prestadas)</option>
              </select>
            </label>
            <label id="wrap-ing-cajas">Cajas vacías entregadas
              <input id="swal-ing-cajas-ent" class="swal2-input" type="number" min="0" step="1" value="0">
            </label>
            <label class="full-width">Observación
              <input id="swal-ing-obs" class="swal2-input" placeholder="Ej: Compra semanal CBN">
            </label>
          </div>`,
        didOpen: () => {
          const prodEl = document.getElementById("swal-ing-prod");
          const cantEl = document.getElementById("swal-ing-cant");
          const precioEl = document.getElementById("swal-ing-precio");
          const totalEl = document.getElementById("swal-ing-total");
          const pagoEstEl = document.getElementById("swal-ing-pago-est");
          const wrapMonto = document.getElementById("wrap-ing-monto");
          const cajasEstEl = document.getElementById("swal-ing-cajas-est");
          const wrapCajas = document.getElementById("wrap-ing-cajas");

          const syncTotal = () => {
            const c = Math.max(0, Number(cantEl.value || 0));
            const p = Math.max(0, Number(precioEl.value || 0));
            totalEl.value = `${(c * p).toFixed(2)} Bs`;
          };
          const syncVisibility = () => {
            wrapMonto.style.display = pagoEstEl.value === "A_CUENTA" ? "" : "none";
            wrapCajas.style.display = cajasEstEl.value === "A_CUENTA" ? "" : "none";
          };
          const setDefaultPrice = () => {
            const opt = prodEl.options[prodEl.selectedIndex];
            if (Number(precioEl.value) === 0 && opt?.dataset?.precio) {
              precioEl.value = Number(opt.dataset.precio).toFixed(2);
            }
            syncTotal();
          };
          prodEl.addEventListener("change", setDefaultPrice);
          cantEl.addEventListener("input", syncTotal);
          precioEl.addEventListener("input", syncTotal);
          pagoEstEl.addEventListener("change", syncVisibility);
          cajasEstEl.addEventListener("change", syncVisibility);
          setDefaultPrice();
          syncVisibility();
        },
        showCancelButton: true,
        confirmButtonText: "Registrar compra / ingreso",
        cancelButtonText: "Cancelar",
        preConfirm: () => {
          const producto_id = Number(document.getElementById("swal-ing-prod").value);
          const provVal = document.getElementById("swal-ing-prov").value;
          const numero_factura = document.getElementById("swal-ing-fact").value.trim() || null;
          const cantidad_cajas = Number(document.getElementById("swal-ing-cant").value);
          const precio_compra = Number(document.getElementById("swal-ing-precio").value || 0);
          const fechaVal = document.getElementById("swal-ing-fecha").value;
          const estado_pago = document.getElementById("swal-ing-pago-est").value;
          const monto_pagado =
            estado_pago === "A_CUENTA"
              ? Number(document.getElementById("swal-ing-monto").value || 0)
              : null;
          const estado_cajas = document.getElementById("swal-ing-cajas-est").value;
          const cajas_entregadas =
            estado_cajas === "A_CUENTA"
              ? Number(document.getElementById("swal-ing-cajas-ent").value || 0)
              : null;
          const observacion = document.getElementById("swal-ing-obs").value.trim() || null;

          if (!Number.isInteger(cantidad_cajas) || cantidad_cajas <= 0) {
            Swal.showValidationMessage("Ingresa una cantidad válida de cajas.");
            return false;
          }
          return {
            producto_id,
            proveedor_id: provVal ? Number(provVal) : null,
            numero_factura,
            cantidad_cajas,
            precio_compra,
            fecha: fechaVal ? `${fechaVal}T12:00:00` : null,
            estado_pago,
            monto_pagado,
            estado_cajas,
            cajas_entregadas,
            observacion,
          };
        },
      });
      if (!result.isConfirmed) return;
      await requestJson("/api/ingresos", { method: "POST", body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Compra / ingreso registrado correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  async function openVentaForm(selectedId = null) {
    try {
      const [products, clientes] = await Promise.all([
        requestJson("/api/productos"),
        requestJson("/api/clientes"),
      ]);
      if (!products.length) {
        Swal.fire("Sin productos", "Primero registra al menos un producto.", "info");
        return;
      }
      const prodOptions = products
        .map(
          (p) =>
            `<option value="${p.id}" data-precio="${p.precio_caja}" data-may-cant="${p.cantidad_mayorista || 10}" data-may-precio="${p.precio_mayorista_caja || 0}" data-unidades="${p.unidades_por_caja}" ${Number(selectedId) === p.id ? "selected" : ""}>${escapeAttribute(p.nombre)} — ${p.precio_caja.toFixed(2)} Bs (Stock: ${p.stock_cajas})</option>`
        )
        .join("");
      const cliOptions = clientes
        .map(
          (c) =>
            `<option value="${c.id}">${escapeAttribute(c.nombre)} (${escapeAttribute(c.tipo_cliente)}) — Deuda: ${c.deuda_dinero_bs.toFixed(2)} Bs</option>`
        )
        .join("");

      const result = await Swal.fire({
        title: "Registrar venta",
        width: 720,
        html: `
          <div class="swal-form-grid">
            <label class="full-width">Producto
              <select id="swal-v-prod" class="swal2-select">${prodOptions}</select>
            </label>
            <label class="full-width">Cliente registrado
              <select id="swal-v-cli" class="swal2-select">
                <option value="">— Seleccionar cliente —</option>
                ${cliOptions}
              </select>
            </label>
            <label>Cantidad de cajas
              <input id="swal-v-cant" class="swal2-input" type="number" min="1" step="1" value="1">
            </label>
            <label>Precio venta / caja para este cliente (Bs)
              <input id="swal-v-precio" class="swal2-input" type="number" min="0" step="0.01" value="0">
              <small id="swal-v-precio-nota" class="text-info"></small>
            </label>
            <label class="full-width">Total calculado (Bs)
              <input id="swal-v-total" class="swal2-input" type="text" readonly>
            </label>
            <label>Estado del dinero
              <select id="swal-v-pago-est" class="swal2-select">
                <option value="CANCELADO">Cancelado (pagó todo)</option>
                <option value="A_CUENTA">A cuenta (pago parcial)</option>
                <option value="DEBE">Debe (fiado / crédito)</option>
              </select>
            </label>
            <label id="wrap-v-pagado">Monto pagado a cuenta (Bs)
              <input id="swal-v-pagado" class="swal2-input" type="number" min="0" step="0.01" value="0">
            </label>
            <label>Estado de cajas / envases
              <select id="swal-v-cajas-est" class="swal2-select">
                <option value="CANCELADO">Cancelado (entregó todas)</option>
                <option value="A_CUENTA">A cuenta (entregó parcial)</option>
                <option value="DEBE">Debe (se llevó prestadas)</option>
              </select>
              <small id="swal-v-cajas-nota" class="text-muted"></small>
            </label>
            <label id="wrap-v-env">Envases / botellas devueltas ahora
              <input id="swal-v-env" class="swal2-input" type="number" min="0" step="1" value="0">
            </label>
            <label class="full-width">Observación
              <input id="swal-v-obs" class="swal2-input" placeholder="Ej: Entrega en tienda">
            </label>
          </div>`,
        didOpen: () => {
          const prodEl = document.getElementById("swal-v-prod");
          const cantEl = document.getElementById("swal-v-cant");
          const precioEl = document.getElementById("swal-v-precio");
          const notaEl = document.getElementById("swal-v-precio-nota");
          const totalEl = document.getElementById("swal-v-total");
          const pagoEstEl = document.getElementById("swal-v-pago-est");
          const wrapPagado = document.getElementById("wrap-v-pagado");
          const pagadoEl = document.getElementById("swal-v-pagado");
          const cajasEstEl = document.getElementById("swal-v-cajas-est");
          const wrapEnv = document.getElementById("wrap-v-env");
          const envEl = document.getElementById("swal-v-env");
          const cajasNotaEl = document.getElementById("swal-v-cajas-nota");

          const syncVisibility = () => {
            wrapPagado.style.display = pagoEstEl.value === "A_CUENTA" ? "" : "none";
            wrapEnv.style.display = cajasEstEl.value === "A_CUENTA" ? "" : "none";
          };

          const recalcTotals = () => {
            const opt = prodEl.options[prodEl.selectedIndex];
            const unidades = Number(opt?.dataset?.unidades || 0);
            const cant = Math.max(0, Number(cantEl.value || 0));
            const precio = Math.max(0, Number(precioEl.value || 0));
            const total = (precio * cant).toFixed(2);
            totalEl.value = `${total} Bs`;
            if (pagoEstEl.value === "CANCELADO") pagadoEl.value = total;
            if (pagoEstEl.value === "DEBE") pagadoEl.value = "0";
            const totalEnv = cant * unidades;
            cajasNotaEl.textContent = unidades > 0 ? `Total envases de la venta: ${totalEnv} (${cant} x ${unidades})` : `Cajas de la venta: ${cant}`;
            if (cajasEstEl.value === "CANCELADO") envEl.value = totalEnv;
            if (cajasEstEl.value === "DEBE") envEl.value = "0";
          };

          const applyAutoPrice = () => {
            const opt = prodEl.options[prodEl.selectedIndex];
            const normal = Number(opt?.dataset?.precio || 0);
            const mayCant = Number(opt?.dataset?.mayCant || 10);
            const mayPrecio = Number(opt?.dataset?.mayPrecio || 0);
            const cant = Math.max(0, Number(cantEl.value || 0));
            if (mayPrecio > 0 && cant >= mayCant) {
              precioEl.value = mayPrecio.toFixed(2);
              notaEl.textContent = `Precio mayorista aplicado (≥ ${mayCant} cajas).`;
            } else {
              precioEl.value = normal.toFixed(2);
              notaEl.textContent = mayPrecio > 0 ? `Mayorista desde ${mayCant} cajas: ${mayPrecio.toFixed(2)} Bs` : "";
            }
            recalcTotals();
          };

          prodEl.addEventListener("change", applyAutoPrice);
          cantEl.addEventListener("input", applyAutoPrice);
          precioEl.addEventListener("input", () => {
            notaEl.textContent = "Precio personalizado para este cliente.";
            recalcTotals();
          });
          pagoEstEl.addEventListener("change", () => {
            syncVisibility();
            recalcTotals();
          });
          cajasEstEl.addEventListener("change", () => {
            syncVisibility();
            recalcTotals();
          });
          syncVisibility();
          applyAutoPrice();
        },
        showCancelButton: true,
        confirmButtonText: "Registrar venta",
        cancelButtonText: "Cancelar",
        preConfirm: () => {
          const producto_id = Number(document.getElementById("swal-v-prod").value);
          const cliVal = document.getElementById("swal-v-cli").value;
          const cantidad_cajas = Number(document.getElementById("swal-v-cant").value);
          const precio_unitario = Number(document.getElementById("swal-v-precio").value);
          const estado_pago = document.getElementById("swal-v-pago-est").value;
          const monto_pagado =
            estado_pago === "A_CUENTA"
              ? Number(document.getElementById("swal-v-pagado").value || 0)
              : null;
          const estado_cajas = document.getElementById("swal-v-cajas-est").value;
          const envases_devueltos =
            estado_cajas === "A_CUENTA"
              ? Number(document.getElementById("swal-v-env").value || 0)
              : 0;
          const observacion = document.getElementById("swal-v-obs").value.trim() || null;

          if (!cliVal) {
            Swal.showValidationMessage("Selecciona un cliente registrado.");
            return false;
          }
          if (!Number.isInteger(cantidad_cajas) || cantidad_cajas <= 0) {
            Swal.showValidationMessage("La cantidad de cajas debe ser mayor a 0.");
            return false;
          }
          return {
            producto_id,
            cliente_id: Number(cliVal),
            cantidad_cajas,
            precio_unitario,
            estado_pago,
            monto_pagado,
            estado_cajas,
            envases_devueltos,
            observacion,
          };
        },
      });
      if (!result.isConfirmed) return;
      await requestJson("/api/ventas", { method: "POST", body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Venta registrada correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  async function openDevolucionForm(selectedProdId = null, prefillCliente = "", prefillMax = null) {
    try {
      const pendientes = await requestJson("/api/envases/pendientes");
      if (!pendientes.length) {
        Swal.fire("Sin pendientes", "No hay envases pendientes de devolución.", "info");
        return;
      }
      const options = pendientes
        .map((item) => {
          const isMatch =
            (selectedProdId && item.producto_id === Number(selectedProdId) && (!prefillCliente || item.cliente === prefillCliente));
          const u = item.unidades_por_caja || 12;
          const c = Math.floor(item.cantidad / u);
          const b = item.cantidad % u;
          const desc = b > 0 ? `${c} cajas comp. + ${b} bot.` : `${c} cajas comp.`;
          return `<option value="${item.producto_id}" data-cliente="${escapeAttribute(item.cliente)}" data-cliente-id="${item.cliente_id || ""}" data-unidades="${u}" data-max="${item.cantidad}" ${isMatch ? "selected" : ""}>${escapeAttribute(item.cliente)} — ${escapeAttribute(item.producto)} (Debe: ${desc} = ${item.cantidad} bot.)</option>`;
        })
        .join("");

      const result = await Swal.fire({
        title: "Registrar devolución de envases",
        width: 660,
        html: `
          <div class="swal-form-grid">
            <label class="full-width">Cliente y producto pendiente
              <select id="swal-dev-item" class="swal2-select">${options}</select>
            </label>
            <label>Cajas vacías completas
              <input id="swal-dev-cajas" class="swal2-input" type="number" min="0" step="1" value="0">
            </label>
            <label>Canastillas solas
              <input id="swal-dev-canastillas" class="swal2-input" type="number" min="0" step="1" value="0">
            </label>
            <label>Botellas sin canastilla
              <input id="swal-dev-botellas" class="swal2-input" type="number" min="0" step="1" value="0">
            </label>
            <label>Total botellas a descontar
              <input id="swal-dev-total" class="swal2-input" type="text" readonly value="0 bot.">
            </label>
            <label class="full-width">Observación
              <input id="swal-dev-obs" class="swal2-input" placeholder="Ej: Devolución en bodega">
            </label>
          </div>`,
        didOpen: () => {
          const selEl = document.getElementById("swal-dev-item");
          const cajasEl = document.getElementById("swal-dev-cajas");
          const botEl = document.getElementById("swal-dev-botellas");
          const totalEl = document.getElementById("swal-dev-total");
          const sync = () => {
            const opt = selEl.options[selEl.selectedIndex];
            const u = Number(opt?.dataset?.unidades || 12);
            const total = Number(cajasEl.value || 0) * u + Number(botEl.value || 0);
            totalEl.value = `${total} bot. (Máx: ${opt?.dataset?.max || 0})`;
          };
          selEl.addEventListener("change", sync);
          cajasEl.addEventListener("input", sync);
          botEl.addEventListener("input", sync);
          sync();
        },
        showCancelButton: true,
        confirmButtonText: "Registrar devolución",
        cancelButtonText: "Cancelar",
        preConfirm: () => {
          const sel = document.getElementById("swal-dev-item");
          const opt = sel.options[sel.selectedIndex];
          const producto_id = Number(sel.value);
          const cliente = opt.dataset.cliente;
          const cliente_id = opt.dataset.clienteId ? Number(opt.dataset.clienteId) : null;
          const cajas_completas = Number(document.getElementById("swal-dev-cajas").value || 0);
          const canastillas_solas = Number(document.getElementById("swal-dev-canastillas").value || 0);
          const botellas_sueltas = Number(document.getElementById("swal-dev-botellas").value || 0);
          const observacion = document.getElementById("swal-dev-obs").value.trim() || null;
          if (cajas_completas <= 0 && canastillas_solas <= 0 && botellas_sueltas <= 0) {
            Swal.showValidationMessage("Ingresa al menos 1 caja completa, canastilla o botella.");
            return false;
          }
          return {
            producto_id,
            cliente_id,
            cliente,
            cantidad_envases: 0,
            cajas_completas,
            canastillas_solas,
            botellas_sueltas,
            observacion,
          };
        },
      });
      if (!result.isConfirmed) return;
      await requestJson("/api/devoluciones", { method: "POST", body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Devolución registrada correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  // ==================== CLIENTES Y DEUDAS ====================
  async function openClienteForm(cliente = null) {
    const result = await Swal.fire({
      title: cliente ? "Editar cliente" : "Registrar nuevo cliente",
      width: 680,
      html: `
        <div class="swal-form-grid">
          <label>Código
            <input id="cli-codigo" class="swal2-input" value="${escapeAttribute(cliente?.codigo || "")}" placeholder="CLI-004" required>
          </label>
          <label>Nombre / Razón Social
            <input id="cli-nombre" class="swal2-input" value="${escapeAttribute(cliente?.nombre || "")}" required>
          </label>
          <label>CI / NIT
            <input id="cli-ci" class="swal2-input" value="${escapeAttribute(cliente?.ci_nit || "")}">
          </label>
          <label>Teléfono
            <input id="cli-tel" class="swal2-input" value="${escapeAttribute(cliente?.telefono || "")}">
          </label>
          <label>Tipo de cliente
            <select id="cli-tipo" class="swal2-select">
              ${["Tienda", "Licorería", "Bar", "Mayorista", "Particular"]
                .map((t) => `<option value="${t}" ${cliente?.tipo_cliente === t ? "selected" : ""}>${t}</option>`)
                .join("")}
            </select>
          </label>
          <label>Límite de crédito (Bs)
            <input id="cli-limite" class="swal2-input" type="number" min="0" step="0.01" value="${valueOrDefault(cliente?.limite_credito, 1000)}">
          </label>
          <label class="full-width">Dirección
            <input id="cli-dir" class="swal2-input" value="${escapeAttribute(cliente?.direccion || "")}">
          </label>
        </div>`,
      showCancelButton: true,
      confirmButtonText: cliente ? "Guardar cambios" : "Registrar cliente",
      cancelButtonText: "Cancelar",
      preConfirm: () => {
        const codigo = document.getElementById("cli-codigo").value.trim();
        const nombre = document.getElementById("cli-nombre").value.trim();
        if (!codigo || !nombre) {
          Swal.showValidationMessage("Código y nombre son obligatorios.");
          return false;
        }
        return {
          codigo,
          nombre,
          ci_nit: document.getElementById("cli-ci").value.trim() || null,
          telefono: document.getElementById("cli-tel").value.trim() || null,
          tipo_cliente: document.getElementById("cli-tipo").value,
          limite_credito: Number(document.getElementById("cli-limite").value || 0),
          direccion: document.getElementById("cli-dir").value.trim() || null,
          activo: true,
        };
      },
    });
    if (!result.isConfirmed) return;
    try {
      const url = cliente ? `/api/clientes/${cliente.id}` : "/api/clientes";
      const method = cliente ? "PUT" : "POST";
      await requestJson(url, { method, body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Cliente guardado correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  async function openPagoDeudaModal(clienteId, nombre, deudaMax) {
    const result = await Swal.fire({
      title: `Cobrar deuda — ${nombre}`,
      html: `
        <div class="swal-form-grid">
          <p class="full-width text-left mb-1">Deuda pendiente actual: <strong>${Number(deudaMax).toFixed(2)} Bs</strong></p>
          <label>Monto a pagar (Bs)
            <input id="pago-monto" class="swal2-input" type="number" min="0.01" max="${deudaMax}" step="0.01" value="${Number(deudaMax).toFixed(2)}">
          </label>
          <label>Método de pago
            <select id="pago-metodo" class="swal2-select">
              <option value="Efectivo">Efectivo</option>
              <option value="QR">QR</option>
              <option value="Transferencia">Transferencia</option>
            </select>
          </label>
          <label class="full-width">Observación
            <input id="pago-obs" class="swal2-input" placeholder="Ej: Abono parcial / Cancelación total">
          </label>
        </div>`,
      showCancelButton: true,
      confirmButtonText: "Registrar pago",
      cancelButtonText: "Cancelar",
      preConfirm: () => {
        const monto_bs = Number(document.getElementById("pago-monto").value);
        const metodo_pago = document.getElementById("pago-metodo").value;
        const observacion = document.getElementById("pago-obs").value.trim() || null;
        if (!monto_bs || monto_bs <= 0) {
          Swal.showValidationMessage("Ingresa un monto válido mayor a 0.");
          return false;
        }
        return { cliente_id: Number(clienteId), monto_bs, metodo_pago, observacion };
      },
    });
    if (!result.isConfirmed) return;
    try {
      await requestJson("/api/pagos", { method: "POST", body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Pago registrado correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  async function openEstadoCuentaModal(clienteId) {
    try {
      const data = await requestJson(`/api/clientes/${clienteId}/estado-cuenta`);
      const ventasRows = data.ventas
        .map(
          (v) =>
            `<tr>
              <td>${v.fecha}</td>
              <td>${escapeAttribute(v.producto)} (${v.cantidad_cajas}c)</td>
              <td>${v.total_bs.toFixed(2)} Bs</td>
              <td>${v.saldo_pendiente_bs.toFixed(2)} Bs</td>
              <td>${v.envases_pendientes}</td>
            </tr>`
        )
        .join("");
      await Swal.fire({
        title: `Estado de cuenta: ${data.cliente.nombre}`,
        width: 760,
        html: `
          <div class="text-left">
            <p>
              <strong>Deuda en dinero:</strong> <span class="badge badge-danger">${data.deuda_dinero_bs.toFixed(2)} Bs</span> &nbsp;|&nbsp;
              <strong>Envases pendientes:</strong> <span class="badge badge-warning">${data.deuda_envases}</span> &nbsp;|&nbsp;
              <strong>Límite crédito:</strong> ${data.cliente.limite_credito.toFixed(2)} Bs
            </p>
            <div style="max-height:260px;overflow:auto;">
              <table class="table table-sm table-bordered">
                <thead><tr><th>Fecha</th><th>Producto</th><th>Total</th><th>Saldo Bs</th><th>Envases pend.</th></tr></thead>
                <tbody>${ventasRows || '<tr><td colspan="5" class="text-center">Sin ventas registradas</td></tr>'}</tbody>
              </table>
            </div>
          </div>`,
      });
    } catch (error) {
      showError(error);
    }
  }

  // ==================== USUARIOS Y ROLES ====================
  async function openUsuarioForm(user = null) {
    try {
      const roles = await requestJson("/api/roles");
      const roleOpts = roles
        .map(
          (r) =>
            `<option value="${r.id}" ${user && user.rol_id === r.id ? "selected" : ""}>${escapeAttribute(r.nombre.toUpperCase())}</option>`
        )
        .join("");
      const result = await Swal.fire({
        title: user ? `Editar usuario: ${user.username}` : "Nuevo usuario",
        width: 640,
        html: `
          <div class="swal-form-grid">
            ${
              user
                ? ""
                : `<label>Usuario<input id="usr-username" class="swal2-input" minlength="3" required></label>`
            }
            <label>Nombre completo
              <input id="usr-nombre" class="swal2-input" value="${escapeAttribute(user?.nombre_completo || "")}" required>
            </label>
            <label>Correo electrónico
              <input id="usr-email" class="swal2-input" type="email" value="${escapeAttribute(user?.email || "")}" required>
            </label>
            <label>Rol
              <select id="usr-rol" class="swal2-select">${roleOpts}</select>
            </label>
            <label>Estado
              <select id="usr-activo" class="swal2-select">
                <option value="true" ${user?.activo !== false ? "selected" : ""}>Activo</option>
                <option value="false" ${user?.activo === false ? "selected" : ""}>Inactivo</option>
              </select>
            </label>
            <label class="full-width">${user ? "Nueva contraseña (opcional)" : "Contraseña"}
              <input id="usr-pass" class="swal2-input" type="password" placeholder="${user ? "Dejar vacío para mantener" : "Mínimo 4 caracteres"}">
            </label>
          </div>`,
        showCancelButton: true,
        confirmButtonText: user ? "Guardar cambios" : "Crear usuario",
        cancelButtonText: "Cancelar",
        preConfirm: () => {
          const nombre_completo = document.getElementById("usr-nombre").value.trim();
          const email = document.getElementById("usr-email").value.trim();
          const rol_id = Number(document.getElementById("usr-rol").value);
          const activo = document.getElementById("usr-activo").value === "true";
          const password = document.getElementById("usr-pass").value;
          if (!nombre_completo || !email) {
            Swal.showValidationMessage("Nombre completo y correo son obligatorios.");
            return false;
          }
          if (!user) {
            const username = document.getElementById("usr-username").value.trim();
            if (username.length < 3 || password.length < 4) {
              Swal.showValidationMessage("Usuario (mín 3) y contraseña (mín 4) son obligatorios.");
              return false;
            }
            return { username, nombre_completo, email, rol_id, activo, password };
          }
          return { nombre_completo, email, rol_id, activo, password: password || null };
        },
      });
      if (!result.isConfirmed) return;
      const url = user ? `/api/usuarios/${user.id}` : "/api/usuarios";
      const method = user ? "PUT" : "POST";
      await requestJson(url, { method, body: JSON.stringify(result.value) });
      await Swal.fire("Listo", "Usuario guardado correctamente.", "success");
      window.location.reload();
    } catch (error) {
      showError(error);
    }
  }

  // ==================== EVENT BINDINGS ====================
  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("btn-nuevo-producto")?.addEventListener("click", () => openProductForm());
    document.getElementById("btn-catalogos")?.addEventListener("click", () => openCatalogsModal());
    document.getElementById("btn-ingreso")?.addEventListener("click", () => openIngresoForm());
    document.getElementById("btn-venta")?.addEventListener("click", () => openVentaForm());
    document.getElementById("btn-devolucion")?.addEventListener("click", () => openDevolucionForm());
    document.getElementById("btn-devolucion-envases-page")?.addEventListener("click", () => openDevolucionForm());
    document.getElementById("btn-nuevo-cliente")?.addEventListener("click", () => openClienteForm());
    document.getElementById("btn-nuevo-usuario")?.addEventListener("click", () => openUsuarioForm());

    const attachFilter = (inputId, tableId) => {
      const input = document.getElementById(inputId);
      const table = document.getElementById(tableId);
      if (!input || !table) return;
      input.addEventListener("input", () => {
        const term = input.value.trim().toLowerCase();
        table.querySelectorAll("tbody tr").forEach((row) => {
          row.style.display = row.textContent.toLowerCase().includes(term) ? "" : "none";
        });
      });
    };
    attachFilter("filtro-productos", "tabla-productos");
    attachFilter("filtro-clientes", "tabla-clientes");

    document.getElementById("tabla-productos")?.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const action = btn.dataset.action;
      if (action === "ingreso") return openIngresoForm(id);
      if (action === "venta") return openVentaForm(id);
      if (action === "devolucion") return openDevolucionForm(id);
      if (action === "edit") {
        try {
          const prod = await requestJson(`/api/productos/${id}`);
          return openProductForm(prod);
        } catch (error) {
          return showError(error);
        }
      }
      if (action === "delete") {
        const confirm = await Swal.fire({
          title: "¿Eliminar producto?",
          text: "Esta acción no se puede deshacer.",
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Sí, eliminar",
          cancelButtonText: "Cancelar",
        });
        if (!confirm.isConfirmed) return;
        try {
          await requestJson(`/api/productos/${id}`, { method: "DELETE" });
          window.location.reload();
        } catch (error) {
          showError(error);
        }
      }
    });

    document.getElementById("tabla-clientes")?.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-client-action]");
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const action = btn.dataset.clientAction;
      if (action === "estado") return openEstadoCuentaModal(id);
      if (action === "pagar") return openPagoDeudaModal(id, btn.dataset.nombre, btn.dataset.deuda);
      if (action === "edit") {
        try {
          const cliente = await requestJson(`/api/clientes/${id}`);
          return openClienteForm(cliente);
        } catch (error) {
          return showError(error);
        }
      }
      if (action === "delete") {
        const confirm = await Swal.fire({
          title: "¿Eliminar cliente?",
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Sí, eliminar",
          cancelButtonText: "Cancelar",
        });
        if (!confirm.isConfirmed) return;
        try {
          await requestJson(`/api/clientes/${id}`, { method: "DELETE" });
          window.location.reload();
        } catch (error) {
          showError(error);
        }
      }
    });

    document.querySelectorAll("button[data-devolucion-rapida]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openDevolucionForm(
          Number(btn.dataset.productoId),
          btn.dataset.cliente,
          Number(btn.dataset.pendientes)
        );
      });
    });

    document.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-envase-bodega]");
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const result = await Swal.fire({
        title: `Envases en bodega — ${btn.dataset.nombre}`,
        html: `
          <div class="swal-form-grid">
            <label class="full-width">Cajas vacías completas (canastilla + botellas)
              <input id="eb-completas" class="swal2-input" type="number" min="0" step="1" value="${btn.dataset.completas}">
            </label>
            <label>Canastillas solas
              <input id="eb-canastillas" class="swal2-input" type="number" min="0" step="1" value="${btn.dataset.canastillas}">
            </label>
            <label>Botellas sin canastilla
              <input id="eb-botellas" class="swal2-input" type="number" min="0" step="1" value="${btn.dataset.botellas}">
            </label>
          </div>`,
        showCancelButton: true,
        confirmButtonText: "Guardar",
        cancelButtonText: "Cancelar",
        preConfirm: () => ({
          cajas_vacias_completas: Number(document.getElementById("eb-completas").value || 0),
          canastillas_solas: Number(document.getElementById("eb-canastillas").value || 0),
          botellas_sueltas: Number(document.getElementById("eb-botellas").value || 0),
        }),
      });
      if (!result.isConfirmed) return;
      try {
        await requestJson(`/api/productos/${id}/envases-bodega`, {
          method: "PUT",
          body: JSON.stringify(result.value),
        });
        await Swal.fire("Listo", "Stock de envases actualizado.", "success");
        window.location.reload();
      } catch (error) {
        showError(error);
      }
    });

    document.querySelectorAll("button[data-cobrar-envase]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const producto_id = Number(btn.dataset.productoId);
        const cliente_id = btn.dataset.clienteId ? Number(btn.dataset.clienteId) : null;
        const cliente = btn.dataset.cliente;
        const pendientes = Number(btn.dataset.pendientes || 0);
        const result = await Swal.fire({
          title: `Cobrar envases — ${cliente}`,
          width: 620,
          html: `
            <div class="swal-form-grid">
              <p class="full-width text-left mb-1">
                Producto: <strong>${escapeAttribute(btn.dataset.producto)}</strong> |
                Pendientes: <strong>${pendientes} bot.</strong><br>
                <small class="text-muted">Tarifa: Canastilla = <strong>50 Bs</strong> | Botella = <strong>3 Bs</strong></small>
              </p>
              <label>Canastillas a cobrar (50 Bs c/u)
                <input id="ce-canastillas" class="swal2-input" type="number" min="0" step="1" value="0">
              </label>
              <label>Botellas a cobrar (3 Bs c/u)
                <input id="ce-botellas" class="swal2-input" type="number" min="0" max="${pendientes}" step="1" value="0">
              </label>
              <label>Total a cobrar (Bs)
                <input id="ce-total" class="swal2-input" type="text" readonly value="0.00 Bs">
              </label>
              <label>Método de pago
                <select id="ce-metodo" class="swal2-select">
                  <option value="Efectivo">Efectivo</option>
                  <option value="QR">QR</option>
                  <option value="Transferencia">Transferencia</option>
                </select>
              </label>
              <label class="full-width">Observación
                <input id="ce-obs" class="swal2-input" placeholder="Ej: Pérdida / reposición en efectivo">
              </label>
            </div>`,
          didOpen: () => {
            const cEl = document.getElementById("ce-canastillas");
            const bEl = document.getElementById("ce-botellas");
            const tEl = document.getElementById("ce-total");
            const sync = () => {
              const total = (Number(cEl.value || 0) * 50) + (Number(bEl.value || 0) * 3);
              tEl.value = `${total.toFixed(2)} Bs`;
            };
            cEl.addEventListener("input", sync);
            bEl.addEventListener("input", sync);
          },
          showCancelButton: true,
          confirmButtonText: "Registrar cobro",
          cancelButtonText: "Cancelar",
          preConfirm: () => {
            const cantidad_canastillas = Number(document.getElementById("ce-canastillas").value || 0);
            const cantidad_botellas = Number(document.getElementById("ce-botellas").value || 0);
            const metodo_pago = document.getElementById("ce-metodo").value;
            const observacion = document.getElementById("ce-obs").value.trim() || null;
            if (cantidad_canastillas <= 0 && cantidad_botellas <= 0) {
              Swal.showValidationMessage("Ingresa al menos 1 canastilla o 1 botella para cobrar.");
              return false;
            }
            return {
              producto_id,
              cliente_id,
              cliente,
              cantidad_canastillas,
              cantidad_botellas,
              metodo_pago,
              observacion,
            };
          },
        });
        if (!result.isConfirmed) return;
        try {
          const resp = await requestJson("/api/envases/cobrar", {
            method: "POST",
            body: JSON.stringify(result.value),
          });
          await Swal.fire("Listo", resp.message || "Cobro registrado.", "success");
          window.location.reload();
        } catch (error) {
          showError(error);
        }
      });
    });

    document.getElementById("tabla-usuarios")?.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-user-action]");
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const action = btn.dataset.userAction;
      if (action === "edit") {
        try {
          const user = await requestJson(`/api/usuarios/${id}`);
          return openUsuarioForm(user);
        } catch (error) {
          return showError(error);
        }
      }
      if (action === "delete") {
        const confirm = await Swal.fire({
          title: "¿Eliminar usuario?",
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Sí, eliminar",
          cancelButtonText: "Cancelar",
        });
        if (!confirm.isConfirmed) return;
        try {
          await requestJson(`/api/usuarios/${id}`, { method: "DELETE" });
          window.location.reload();
        } catch (error) {
          showError(error);
        }
      }
    });
  });
})();
