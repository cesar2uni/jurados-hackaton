const JURADO_ID_KEY = 'jurado_id';
const JURADO_NOMBRE_KEY = 'jurado_nombre';

let criterios = [];
let equipos = [];
let calificacionesMap = new Map(); // key: `${equipo_id}_${criterio_id}` -> puntaje

function calKey(equipoId, criterioId) {
  return `${equipoId}_${criterioId}`;
}

async function init() {
  if (!supabaseClient) {
    document.getElementById('who-screen').hidden = false;
    document.getElementById('jurado-picker').innerHTML =
      '<p class="error-text">La app todavía no está conectada a Supabase. Configura SUPABASE_URL y SUPABASE_ANON_KEY en js/supabaseClient.js.</p>';
    return;
  }
  const juradoId = localStorage.getItem(JURADO_ID_KEY);
  if (juradoId) {
    await showRatingScreen(juradoId, localStorage.getItem(JURADO_NOMBRE_KEY));
  } else {
    await showWhoScreen();
  }
}

async function showWhoScreen() {
  document.getElementById('rating-screen').hidden = true;
  const whoScreen = document.getElementById('who-screen');
  whoScreen.hidden = false;

  const { data, error } = await supabaseClient.from('jurados').select('*').order('id');
  const picker = document.getElementById('jurado-picker');
  picker.innerHTML = '';

  if (error) {
    picker.innerHTML = `<p class="error-text">Error cargando jurados: ${error.message}</p>`;
    return;
  }

  if (!data || data.length === 0) {
    picker.innerHTML = `<p>No hay jurados registrados todavía. Pide al administrador que los cree en el panel de Admin.</p>`;
    return;
  }

  data.forEach(j => {
    const btn = document.createElement('button');
    btn.className = 'jurado-btn';
    btn.textContent = j.nombre;
    btn.addEventListener('click', () => {
      localStorage.setItem(JURADO_ID_KEY, j.id);
      localStorage.setItem(JURADO_NOMBRE_KEY, j.nombre);
      showRatingScreen(j.id, j.nombre);
    });
    picker.appendChild(btn);
  });
}

async function showRatingScreen(juradoId, juradoNombre) {
  document.getElementById('who-screen').hidden = true;
  const ratingScreen = document.getElementById('rating-screen');
  ratingScreen.hidden = false;
  document.getElementById('jurado-nombre-header').textContent = juradoNombre || 'Jurado';

  const [criteriosRes, equiposRes, calRes] = await Promise.all([
    supabaseClient.from('criterios').select('*').order('orden'),
    supabaseClient.from('equipos').select('*').order('bloque').order('numero_expositor'),
    supabaseClient.from('calificaciones').select('*').eq('jurado_id', juradoId)
  ]);

  criterios = criteriosRes.data || [];
  equipos = equiposRes.data || [];

  calificacionesMap = new Map();
  (calRes.data || []).forEach(c => {
    calificacionesMap.set(calKey(c.equipo_id, c.criterio_id), c.puntaje);
  });

  renderEquipos(juradoId);
  updateProgress();
}

function renderEquipos(juradoId) {
  const groups = {
    'Hematológica_1': document.getElementById('hema-bloque1'),
    'Hematológica_2': document.getElementById('hema-bloque2'),
    'Neuroalianza_1': document.getElementById('neuro-bloque1'),
    'Neuroalianza_2': document.getElementById('neuro-bloque2'),
  };
  Object.values(groups).forEach(el => el.innerHTML = '');

  equipos.forEach(equipo => {
    const key = `${equipo.ruta}_${equipo.bloque}`;
    const container = groups[key];
    if (!container) return;
    container.appendChild(buildEquipoCard(equipo, juradoId));
  });
}

function buildEquipoCard(equipo, juradoId) {
  const details = document.createElement('details');
  details.className = 'equipo-card';
  details.dataset.equipoId = equipo.id;

  const summary = document.createElement('summary');
  summary.innerHTML = `
    <span class="equipo-num">#${equipo.numero_expositor}</span>
    <span class="equipo-nombre">${escapeHtml(equipo.nombre)}</span>
    <span class="equipo-status" data-status-for="${equipo.id}"></span>
  `;
  details.appendChild(summary);

  const list = document.createElement('div');
  list.className = 'criterios-list';

  criterios.forEach(criterio => {
    const row = document.createElement('div');
    row.className = 'criterio-row';

    const nombre = document.createElement('div');
    nombre.className = 'criterio-nombre';
    nombre.textContent = criterio.nombre;
    row.appendChild(nombre);

    const selector = document.createElement('div');
    selector.className = 'puntaje-selector';
    selector.dataset.criterioId = criterio.id;

    const current = calificacionesMap.get(calKey(equipo.id, criterio.id));

    for (let val = 0; val <= 4; val++) {
      const btn = document.createElement('button');
      btn.textContent = val;
      btn.dataset.val = val;
      if (current === val) btn.classList.add('selected');
      btn.addEventListener('click', () => selectPuntaje(equipo.id, criterio.id, val, juradoId, details, selector));
      selector.appendChild(btn);
    }

    row.appendChild(selector);
    list.appendChild(row);
  });

  details.appendChild(list);
  updateEquipoStatus(equipo.id, details);
  return details;
}

async function selectPuntaje(equipoId, criterioId, val, juradoId, cardEl, selectorEl) {
  selectorEl.querySelectorAll('button').forEach(b => {
    b.classList.toggle('selected', Number(b.dataset.val) === val);
  });

  calificacionesMap.set(calKey(equipoId, criterioId), val);
  updateEquipoStatus(equipoId, cardEl);
  updateProgress();

  const { error } = await supabaseClient.from('calificaciones').upsert({
    equipo_id: equipoId,
    jurado_id: juradoId,
    criterio_id: criterioId,
    puntaje: val,
    updated_at: new Date().toISOString()
  }, { onConflict: 'equipo_id,jurado_id,criterio_id' });

  if (error) {
    console.error('Error guardando calificación:', error);
  }
}

function isEquipoCompleto(equipoId) {
  return criterios.every(c => calificacionesMap.has(calKey(equipoId, c.id)));
}

function updateEquipoStatus(equipoId, cardEl) {
  const statusEl = cardEl.querySelector(`[data-status-for="${equipoId}"]`);
  if (!statusEl) return;
  const ratedCount = criterios.filter(c => calificacionesMap.has(calKey(equipoId, c.id))).length;
  const completo = ratedCount === criterios.length;
  statusEl.textContent = completo ? '✓ Completo' : `${ratedCount}/${criterios.length}`;
  statusEl.classList.toggle('completo', completo);
}

function updateProgress() {
  const total = equipos.length;
  const completos = equipos.filter(e => isEquipoCompleto(e.id)).length;
  document.getElementById('progress-label').textContent = `${completos}/${total} equipos calificados`;
  const pct = total ? Math.round((completos / total) * 100) : 0;
  document.getElementById('progress-fill').style.width = `${pct}%`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

document.getElementById('change-jurado-btn')?.addEventListener('click', () => {
  localStorage.removeItem(JURADO_ID_KEY);
  localStorage.removeItem(JURADO_NOMBRE_KEY);
  document.getElementById('rating-screen').hidden = true;
  showWhoScreen();
});

init();
