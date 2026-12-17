const consultaURL = 'https://gyvztqpvgtinxoqhyfbw.supabase.co';
const consultaKey = 'sb_publishable_m5tDCWoaiu-xP-lezwd3Lg_rlUfq118';
const consultaGet = id => document.getElementById(id);
const consultaMonto = n => 'S/ ' + Number(n).toFixed(2);
(async () => {
  const token = location.hash.slice(1);
  const mensaje = consultaGet('mensaje');
  const invalido = 'Este enlace no está disponible. Pide un enlace actualizado a Grafiplot.';
  if (!/^[0-9a-f]{64}$/.test(token)) { mensaje.textContent = invalido; return; }
  try {
    const response = await fetch(consultaURL + '/rest/v1/rpc/grafiplot_consulta_leer', {
      method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { apikey: consultaKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({p_token: token})
    });
    if (!response.ok) throw new Error('Consulta no disponible');
    const p = await response.json();
    if (!p) { mensaje.textContent = invalido; return; }
    consultaGet('estado').textContent = p.estado;
    const lista = consultaGet('formatos');
    for (const row of p.detalle || []) {
      const li = document.createElement('li');
      li.textContent = Number(row.cantidad) + ' · Formato ' + row.formato;
      lista.append(li);
    }
    if (!lista.children.length) {
      const li = document.createElement('li');
      li.textContent = 'Trabajo registrado por Grafiplot.';
      lista.append(li);
    }
    for (const field of ['total','abono','saldo']) consultaGet(field).textContent = consultaMonto(p[field]);
    if (typeof p.nota_cliente === 'string' && p.nota_cliente.trim()) {
      consultaGet('nota-texto').textContent = p.nota_cliente;
      consultaGet('nota-cliente').hidden = false;
    }
    consultaGet('detalle').hidden = false;
    mensaje.hidden = true;
  } catch {
    mensaje.textContent = 'No se pudo consultar el trabajo. Recarga la página para intentar otra vez.';
  }
})();
