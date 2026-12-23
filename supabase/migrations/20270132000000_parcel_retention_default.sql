-- * Las encomiendas son las que más fotos suman al año (Storage del plan gratis: 1 GB): un condominio nuevo parte en 3 meses.
-- * No cambia el plazo que ya tiene cada condominio: lo elige la administración en Plazos de conservación.
alter table public.community_settings alter column parcel_retention_months set default 3;
