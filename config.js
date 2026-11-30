// =====================================================================
//  CONFIGURACIÓN — lo único que hay que editar para poner la app en marcha.
//  Los dos primeros datos están en Supabase > Project Settings > API
//  (la "anon public key" es pública por diseño; la seguridad la dan
//  las reglas de supabase/schema.sql).
// =====================================================================
export default {
  SUPABASE_URL: 'https://voqrgeclvcjkmwduxohd.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_p2aglkCjZAHOskTeDDRK3g_4NcxclVL',

  ACADEMIA: 'Academia Formativa de Fútbol Concón',
  LUGAR: 'Estadio Atlético de Concón',
  HORA_INICIO: '16:30',
  HORA_FIN: '18:30',
  DIAS_ENTRENAMIENTO: [2, 4], // 0=domingo, 1=lunes, 2=martes ... 4=jueves
};
