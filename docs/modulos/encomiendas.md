# Encomiendas

Parte de la [documentación de arquitectura](../arquitectura.md). Paquetes y cartas certificadas que recibe la caseta.

**Encomiendas** (módulo `parcels`, contratable y apagable; de las cartas, solo las certificadas): en `/encomiendas`, la conserjería y la administración (`parcels:manage`) registran cada paquete o **carta certificada** ("Qué llegó"; tiene plazos, así que siempre es importante y se avisa aunque nadie la haya anunciado: `letter` e `important` en `parcels`): vivienda, destinatario (una persona de la casa u "Otra persona", con el nombre de la etiqueta), paquetes, empresa (`config.parcels.couriers` u otra), cómo es, frágil o refrigerada y una foto opcional. Antes de guardar se muestra la casa en grande para confirmarla ("Revisa antes de avisar").

**Solo el destinatario la ve y recibe el aviso**, nunca el resto de su casa (puede ser un regalo) ni el comité; si el nombre no es de la casa, la ven sus titulares (`isParcelOwner()`, y en la base la RLS de `parcels` y `parcel_recipients()`).

**Avisar por WhatsApp:** la app no lo envía, lo decide el conserje: "Avisar por WhatsApp" abre el chat con el mensaje escrito (`parcelMessage()`; `wa.me` solo lleva texto) y, si hay foto, "Enviar con foto" usa el menú Compartir del celular (`SharePhotoButton`; no aparece donde el navegador no comparte archivos). Sin celular, dice que avise por citófono.

**Entregar:** se elige quién la retira: el destinatario, cualquiera de la casa o la persona autorizada; se guarda su nombre y al destinatario le llega "X retiró tu encomienda" si la retiró otro. No se pide firma ni documento, salvo a la persona autorizada.

**El destinatario** puede autorizar a alguien de fuera con nombre y documento, solo para esa encomienda (quienes viven con él no lo necesitan); decir "No es mío" (la caseta recibe el aviso y debe corregir el destinatario antes de entregarla), y anunciar que espera una (empresa, día, cómo reconocerla y **qué debe hacer la caseta**: recibirla, es importante o no recibirla; una carta certificada siempre es importante, porque rechazarla no detiene sus plazos): la caseta lo ve al elegir la vivienda, "Es esta" completa los datos y el anuncio se borra al registrarla (`matchExpected()`) o a los 7 días (30 si lleva una indicación: `EXPECTED_PARCEL_DAYS` e `INSTRUCTION_DAYS`; la base repite los números).

**Indicaciones de los vecinos:** las importantes y las que no se reciben van arriba en Encomiendas (`InstructionList`, y su número en el inicio de la caseta), para que las vea todo conserje en cualquier turno y no dependan de la memoria de quien atendió. Con "La rechacé" (`refuse_expected_parcel()`), la que el vecino pidió no recibir queda en el historial como "No recibida" (cerrada, motivo `refused`) y a él le llega el aviso; sin su anuncio, la caseta recibe como siempre.

**Corregir y cerrar** (menú ⋮): casa o destinatario equivocados (avisa al nuevo); "Cerrar sin entregar", un caso de borde, con un motivo (`closeOptions`: ya no vive aquí, nadie la reclamó u otro motivo, que se explica en la observación) que el destinatario recibe. No hay motivo de devolución: quien compró por error la retira y la devuelve por su cuenta; a una ya entregada se le agrega una nota, sin rehacer el registro. A la empresa de despacho la app no le avisa.

**Recordatorio:** desde el día siguiente a su llegada y hasta que la retiren, el destinatario recibe uno cada `community_settings.parcel_reminder_days` (1 por defecto: todos los días; lo cambia la administración en Administración → Configuración → Encomiendas sin retirar, una tarjeta que cerrada muestra los valores y al abrirla con el chevron los campos, `parcels:settings`; una refrigerada o importante, siempre todos los días), solo en la campana (`remind_parcels()`, pg_cron diario). Cada uno reemplaza al anterior y desaparece al entregarla o cerrarla.

**Aviso a la administración:** si lleva `community_settings.parcel_admin_alert_days` días sin retirar (5 por defecto, en el mismo formulario), la administración recibe uno solo por encomienda en la campana (`alert_unclaimed_parcels()`, pg_cron diario), que también desaparece al entregarla o cerrarla; la app nunca la cierra sola, porque el paquete sigue en la caseta. Aparte, la caseta la ve "Atrasada" a los 3 días (`LATE_DAYS`; una refrigerada o importante, a uno), sin recargar: la página se vuelve a leer cuando una pasa a atrasada (`parcelChanges()` con `RefreshAt`) y al volver a la pestaña (`RefreshOnReturn`); sin lectura periódica, porque lo de los vecinos (una indicación, "No es mío") cambia pocas veces al día.

**Historial** (`/encomiendas/historial`): por fecha de llegada, con buscador. Con el conserje de turno encendido, cada una dice quién la recibió y quién la entregó.

**En la base**, solo las funciones escriben en `parcels` (`register_parcel()`, `deliver_parcel()`, `close_parcel()`…), que revisan quién puede y crean las notificaciones.

**Fotos:** más livianas que las del muro (`config.parcels`: 960 px y 120 KB; miniatura de 320 px y 30 KB) porque son muchas al año, en el bucket privado `parcels`. Las encomiendas entregadas o cerradas se borran pasado su plazo (3, 6 o 12 meses, 3 por defecto, `purge_old_parcels()`) y sus fotos, con el cron mensual. Encomiendas de ejemplo en `demo.ts` (también en el seed).
