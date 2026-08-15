let allJurados = [];
let allEquipos = [];
let allCriterios = [];
let allCalificaciones = [];

const RUTAS = ['Hematológica', 'Neuroalianza'];

// ---------- Auth ----------

async function checkSession() {
  if (!supabaseClient) {
    showLoginScreen();
    document.getElementById('login-error').textContent =
      'La app todavía no está conectada a Supabase. Configura SUPABASE_URL y SUPABASE_ANON_KEY en js/supabaseClient.js.';
    return;
  }
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
      showAdminPanel();
    } else {
      showLoginScreen();
    }
  } catch (e) {
    showLoginScreen();
    document.getElementById('login-error').textContent = 'No se pudo conectar con Supabase: ' + e.message;
  }
}

function showLoginScreen() {
  document.getElementById('admin-panel').hidden = true;
  document.getElementById('login-screen').hidden = false;
}

async function showAdminPanel() {
  document.getElementById('login-screen').hidden = true;
  document.getElementById('admin-panel').hidden = false;
  await loadAllData();
  renderDashboard();
  renderDetalleJuradoSelect();
  renderEquiposTable();
  renderCriteriosTable();
  renderJuradosTable();
}

document.getElementById('login-btn').addEventListener('click', async () => {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');
  errorEl.textContent = '';

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    errorEl.textContent = 'No se pudo iniciar sesión: ' + error.message;
    return;
  }
  showAdminPanel();
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
  showLoginScreen();
});

// ---------- Tabs ----------

document.querySelectorAll('.admin-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
  });
});

// ---------- Data loading ----------

async function loadAllData() {
  const [j, e, c, cal] = await Promise.all([
    supabaseClient.from('jurados').select('*').order('id'),
    supabaseClient.from('equipos').select('*').order('bloque').order('numero_expositor'),
    supabaseClient.from('criterios').select('*').order('orden'),
    supabaseClient.from('calificaciones').select('*'),
  ]);
  allJurados = j.data || [];
  allEquipos = e.data || [];
  allCriterios = c.data || [];
  allCalificaciones = cal.data || [];
}

async function reloadAndRerender() {
  await loadAllData();
  renderDashboard();
  renderDetalleJuradoSelect();
  renderEquiposTable();
  renderCriteriosTable();
  renderJuradosTable();
}

// ---------- Scoring ----------

function calificacionesFor(equipoId, juradoId) {
  return allCalificaciones.filter(c => c.equipo_id === equipoId && c.jurado_id === juradoId);
}

function equipoScoreForJurado(equipoId, juradoId) {
  const ratings = calificacionesFor(equipoId, juradoId);
  if (allCriterios.length === 0 || ratings.length < allCriterios.length) return null;

  let score = 0;
  for (const criterio of allCriterios) {
    const rating = ratings.find(r => r.criterio_id === criterio.id);
    if (!rating) return null;
    score += (rating.puntaje / 4) * criterio.peso;
  }
  return score * 100;
}

function equipoAverage(equipoId) {
  const scores = allJurados
    .map(j => equipoScoreForJurado(equipoId, j.id))
    .filter(s => s !== null);
  if (scores.length === 0) return null;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

function buildRanking() {
  // returns { ruta: [{equipo, average, position}] } sorted desc by average, nulls last
  const byRuta = {};
  RUTAS.forEach(r => {
    const equiposRuta = allEquipos.filter(e => e.ruta === r);
    const withScores = equiposRuta.map(e => ({ equipo: e, average: equipoAverage(e.id) }));
    withScores.sort((a, b) => {
      if (a.average === null && b.average === null) return 0;
      if (a.average === null) return 1;
      if (b.average === null) return -1;
      return b.average - a.average;
    });
    let position = 0;
    withScores.forEach(item => {
      if (item.average !== null) {
        position += 1;
        item.position = position;
      } else {
        item.position = null;
      }
    });
    byRuta[r] = withScores;
  });
  return byRuta;
}

// ---------- Dashboard ----------

function medalFor(position) {
  if (position === 1) return '<span class="medal gold">1°</span>';
  if (position === 2) return '<span class="medal silver">2°</span>';
  if (position === 3) return '<span class="medal bronze">3°</span>';
  return position ? position + '°' : '-';
}

function renderDashboard() {
  const ranking = buildRanking();
  const tbody = document.getElementById('dashboard-tbody');
  tbody.innerHTML = '';

  RUTAS.forEach(ruta => {
    ranking[ruta].forEach(({ equipo, average, position }) => {
      const tr = document.createElement('tr');
      const rutaClass = ruta === 'Hematológica' ? 'hematologica' : 'neuroalianza';
      tr.innerHTML = `
        <td><span class="ruta-tag ${rutaClass}">${ruta}</span></td>
        <td>${medalFor(position)}</td>
        <td>${equipo.numero_expositor}</td>
        <td>${escapeHtml(equipo.nombre)}</td>
        <td class="score-cell">${average !== null ? average.toFixed(1) : 'Sin calificar'}</td>
      `;
      tbody.appendChild(tr);
    });
  });
}

// ---------- Detalle por jurado ----------

function renderDetalleJuradoSelect() {
  const select = document.getElementById('jurado-select');
  const current = select.value;
  select.innerHTML = allJurados.map(j => `<option value="${j.id}">${escapeHtml(j.nombre)}</option>`).join('');
  if (current) select.value = current;
  renderDetalleTable();
}

document.getElementById('jurado-select').addEventListener('change', renderDetalleTable);

function renderDetalleTable() {
  const juradoId = Number(document.getElementById('jurado-select').value);
  const theadRow = document.getElementById('detalle-thead-row');
  theadRow.innerHTML = '<th>Equipo</th>' + allCriterios.map(c => `<th>${escapeHtml(c.nombre)}</th>`).join('');

  const tbody = document.getElementById('detalle-tbody');
  tbody.innerHTML = '';

  allEquipos.forEach(equipo => {
    const tr = document.createElement('tr');
    let cells = `<td>#${equipo.numero_expositor} ${escapeHtml(equipo.nombre)}</td>`;
    allCriterios.forEach(criterio => {
      const rating = allCalificaciones.find(c => c.equipo_id === equipo.id && c.jurado_id === juradoId && c.criterio_id === criterio.id);
      cells += `<td>${rating ? rating.puntaje : '-'}</td>`;
    });
    tr.innerHTML = cells;
    tbody.appendChild(tr);
  });
}

// ---------- Gestión de equipos ----------

function renderEquiposTable() {
  const tbody = document.getElementById('equipos-tbody');
  tbody.innerHTML = '';
  allEquipos.forEach(equipo => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input class="inline-input" type="number" value="${equipo.numero_expositor}" data-field="numero_expositor"></td>
      <td><input class="inline-input" type="text" value="${escapeAttr(equipo.nombre)}" data-field="nombre"></td>
      <td>
        <select class="inline-input" data-field="ruta">
          ${RUTAS.map(r => `<option value="${r}" ${r === equipo.ruta ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
      </td>
      <td>
        <select class="inline-input" data-field="bloque">
          <option value="1" ${equipo.bloque === 1 ? 'selected' : ''}>1</option>
          <option value="2" ${equipo.bloque === 2 ? 'selected' : ''}>2</option>
        </select>
      </td>
      <td class="actions-cell">
        <button class="btn btn-secondary btn-small save-equipo-btn">Guardar</button>
        <button class="btn btn-danger btn-small delete-equipo-btn">Eliminar</button>
      </td>
    `;
    tr.querySelector('.save-equipo-btn').addEventListener('click', () => saveEquipo(equipo.id, tr));
    tr.querySelector('.delete-equipo-btn').addEventListener('click', () => deleteEquipo(equipo.id));
    tbody.appendChild(tr);
  });
}

async function saveEquipo(id, tr) {
  const numero_expositor = Number(tr.querySelector('[data-field="numero_expositor"]').value);
  const nombre = tr.querySelector('[data-field="nombre"]').value.trim();
  const ruta = tr.querySelector('[data-field="ruta"]').value;
  const bloque = Number(tr.querySelector('[data-field="bloque"]').value);

  const { error } = await supabaseClient.from('equipos').update({ numero_expositor, nombre, ruta, bloque }).eq('id', id);
  if (error) { alert('Error guardando equipo: ' + error.message); return; }
  await reloadAndRerender();
}

async function deleteEquipo(id) {
  if (!confirm('¿Eliminar este equipo? Esto también borrará sus calificaciones.')) return;
  const { error } = await supabaseClient.from('equipos').delete().eq('id', id);
  if (error) { alert('Error eliminando equipo: ' + error.message); return; }
  await reloadAndRerender();
}

document.getElementById('add-equipo-btn').addEventListener('click', async () => {
  const { error } = await supabaseClient.from('equipos').insert({
    numero_expositor: allEquipos.length + 1,
    nombre: 'Nuevo equipo',
    ruta: 'Hematológica',
    bloque: 1
  });
  if (error) { alert('Error creando equipo: ' + error.message); return; }
  await reloadAndRerender();
});

// ---------- Gestión de criterios ----------

function renderCriteriosTable() {
  const tbody = document.getElementById('criterios-tbody');
  tbody.innerHTML = '';
  allCriterios.forEach(criterio => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input class="inline-input" type="number" value="${criterio.orden}" data-field="orden" style="width:70px"></td>
      <td><input class="inline-input" type="text" value="${escapeAttr(criterio.nombre)}" data-field="nombre"></td>
      <td><input class="inline-input" type="number" value="${(criterio.peso * 100).toFixed(0)}" data-field="peso" style="width:80px"></td>
      <td class="actions-cell">
        <button class="btn btn-secondary btn-small save-criterio-btn">Guardar</button>
        <button class="btn btn-danger btn-small delete-criterio-btn">Eliminar</button>
      </td>
    `;
    tr.querySelector('.save-criterio-btn').addEventListener('click', () => saveCriterio(criterio.id, tr));
    tr.querySelector('.delete-criterio-btn').addEventListener('click', () => deleteCriterio(criterio.id));
    tbody.appendChild(tr);
  });

  const totalPeso = allCriterios.reduce((sum, c) => sum + c.peso, 0) * 100;
  const warningEl = document.getElementById('peso-warning');
  if (Math.abs(totalPeso - 100) > 0.01) {
    warningEl.innerHTML = `<div class="weight-warning">⚠ La suma de los pesos es ${totalPeso.toFixed(0)}%, debería ser 100%.</div>`;
  } else {
    warningEl.innerHTML = `<div class="weight-ok">✓ La suma de los pesos es 100%.</div>`;
  }
}

async function saveCriterio(id, tr) {
  const orden = Number(tr.querySelector('[data-field="orden"]').value);
  const nombre = tr.querySelector('[data-field="nombre"]').value.trim();
  const pesoPct = Number(tr.querySelector('[data-field="peso"]').value);
  const peso = pesoPct / 100;

  const { error } = await supabaseClient.from('criterios').update({ orden, nombre, peso }).eq('id', id);
  if (error) { alert('Error guardando criterio: ' + error.message); return; }
  await reloadAndRerender();
}

async function deleteCriterio(id) {
  if (!confirm('¿Eliminar este criterio? Esto también borrará las calificaciones asociadas.')) return;
  const { error } = await supabaseClient.from('criterios').delete().eq('id', id);
  if (error) { alert('Error eliminando criterio: ' + error.message); return; }
  await reloadAndRerender();
}

document.getElementById('add-criterio-btn').addEventListener('click', async () => {
  const { error } = await supabaseClient.from('criterios').insert({
    nombre: 'Nuevo criterio',
    peso: 0,
    orden: allCriterios.length + 1
  });
  if (error) { alert('Error creando criterio: ' + error.message); return; }
  await reloadAndRerender();
});

// ---------- Gestión de jurados ----------

function renderJuradosTable() {
  const tbody = document.getElementById('jurados-tbody');
  tbody.innerHTML = '';
  allJurados.forEach(jurado => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input class="inline-input" type="text" value="${escapeAttr(jurado.nombre)}" data-field="nombre"></td>
      <td class="actions-cell">
        <button class="btn btn-secondary btn-small save-jurado-btn">Guardar</button>
        <button class="btn btn-danger btn-small delete-jurado-btn">Eliminar</button>
      </td>
    `;
    tr.querySelector('.save-jurado-btn').addEventListener('click', () => saveJurado(jurado.id, tr));
    tr.querySelector('.delete-jurado-btn').addEventListener('click', () => deleteJurado(jurado.id));
    tbody.appendChild(tr);
  });
}

async function saveJurado(id, tr) {
  const nombre = tr.querySelector('[data-field="nombre"]').value.trim();
  const { error } = await supabaseClient.from('jurados').update({ nombre }).eq('id', id);
  if (error) { alert('Error guardando jurado: ' + error.message); return; }
  await reloadAndRerender();
}

async function deleteJurado(id) {
  if (!confirm('¿Eliminar este jurado? Esto también borrará sus calificaciones.')) return;
  const { error } = await supabaseClient.from('jurados').delete().eq('id', id);
  if (error) { alert('Error eliminando jurado: ' + error.message); return; }
  await reloadAndRerender();
}

document.getElementById('add-jurado-btn').addEventListener('click', async () => {
  const nombre = prompt('Nombre del nuevo jurado:');
  if (!nombre || !nombre.trim()) return;
  const { error } = await supabaseClient.from('jurados').insert({ nombre: nombre.trim() });
  if (error) { alert('Error creando jurado: ' + error.message); return; }
  await reloadAndRerender();
});

// ---------- Exportar ----------

function buildExportRows() {
  const ranking = buildRanking();
  const rows = [];
  RUTAS.forEach(ruta => {
    ranking[ruta].forEach(({ equipo, average, position }) => {
      rows.push({
        Ruta: ruta,
        Posicion: position || '-',
        'N Expositor': equipo.numero_expositor,
        Equipo: equipo.nombre,
        'Puntaje (0-100)': average !== null ? Number(average.toFixed(1)) : 'Sin calificar'
      });
    });
  });
  return rows;
}

document.getElementById('export-excel-btn').addEventListener('click', () => {
  const rows = buildExportRows();
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Resultados');
  XLSX.writeFile(wb, 'resultados-feria-innovacion-salud-2026.xlsx');
});

document.getElementById('export-pdf-btn').addEventListener('click', () => {
  const rows = buildExportRows();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.text('Resultados - Feria Innovación en Salud 2026', 14, 14);
  doc.autoTable({
    startY: 20,
    head: [['Ruta', 'Pos.', 'N° Expositor', 'Equipo', 'Puntaje (0-100)']],
    body: rows.map(r => [r.Ruta, r.Posicion, r['N Expositor'], r.Equipo, r['Puntaje (0-100)']]),
  });
  doc.save('resultados-feria-innovacion-salud-2026.pdf');
});

// ---------- Utils ----------

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function escapeAttr(str) {
  return String(str ?? '').replace(/"/g, '&quot;');
}

checkSession();
