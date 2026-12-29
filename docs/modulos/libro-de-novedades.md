# Libro de novedades

Parte de la [documentación de arquitectura](../arquitectura.md). Lo que anota la caseta en cada turno, y los reclamos.

**Libro de novedades** (módulo `logbook`, contratable y apagable; reemplaza al libro de papel de cada turno de la caseta): en `/libro` la conserjería anota lo que pasa en su turno, una **novedad** (ronda, portón abierto, CCTV sin observaciones) o un **reclamo** (ruidos molestos, auto mal estacionado), con la actividad, la hora (vacía, la de ahora; una adelantada hasta una hora es un error de tipeo ("Esa hora aún no llega") y una más adelantada es de ayer, para lo anotado pasada la medianoche, y el campo lo dice ("Se anotará ayer, lun 14 dic"): `logbookTime()`; la base acepta solo las últimas 24 horas), un detalle opcional (con la barra de formato, sin emojis), en un reclamo la vivienda (opcional) y hasta `config.logbook.maxPhotos` fotos, livianas como las de Encomiendas (bucket privado `logbook`).

**Frases rápidas** (`logbook_phrases`, en `/libro/frases`, las escriben la conserjería, la administración y el super administrador: `logbook:phrases`): lo que se anota en cada turno, con un toque; cada una puede traer un detalle opcional, que al tocarla llena también el campo "Detalle" (una sin detalle no borra lo ya escrito).

**Quién lo lee:** la caseta y la administración, y los responsables del comité solo si la administración enciende "Leer el libro de novedades" (`committeeLogbook`, parte apagada); nunca los vecinos (`visibleModules()` no les muestra el módulo y la base, `can_read_logbook()`).

**El libro** se lee por día, del primer turno de la mañana al del día siguiente (`logbookDayRange()`, con los horarios de turno de la caseta: el turno de noche queda en el día en que empezó), agrupado por turno ("Turno 08:00 a 20:00", `groupByShift()`), con "Anterior" y "Siguiente", la fecha que al tocarla abre el calendario de la app para ir a un día puntual (`LogbookDayPicker`, con `Calendar`: la administración revisa días pasados; sin días futuros) y el filtro "Tipo"; arriba, los **reclamos abiertos** de cualquier día. Firma el conserje de turno o, sin él, "Conserjería" (el comité habilitado también ve el nombre: `concierge_names()`).

**Nada se borra:** quien lo anotó lo corrige desde el menú ⋮ hasta el cambio de turno, con el mismo conserje de turno (`canCorrectLogbook()`, en la base `correct_logbook_entry()` con `shift_end_after()`), y lo que decía queda a la vista en "Antes decía" (`logbook_entry_versions`) con la marca "Corregido".

**Reclamos:** parten "Abierto", avisan en la campana a quienes los responden (la administración y el comité habilitado: `logbook_readers()`; las novedades no avisan) y la administración o el comité los responden para la caseta y los cierran (`answer_logbook_complaint()`; al cerrarlo se va el aviso) o reabren. La respuesta guardada se lee como texto; "Editar respuesta" la corrige.

**En la base**, los registros los escriben solo las funciones (`add_logbook_entry()`, que copia quién lo anotó de la sesión); `purge_old_logbook()` (pg_cron, semanal) los borra pasado "Libro de novedades" en Plazos de conservación (24 meses por defecto) y el cron mensual, sus fotos. Libro y frases de ejemplo en `demo.ts` (también en el seed).
