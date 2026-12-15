begin;

create table public.web_chat_handoff (
  wa_id text primary key,
  petugas uuid,
  nama text,
  revisi bigint not null default 0,
  berubah timestamptz not null default now()
);
alter table public.web_chat_handoff enable row level security;
revoke all on public.web_chat_handoff from anon, authenticated;

create function public.imagr_web_handoff(p_wa text, p_aksi text, p_teks text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  pengguna uuid := auth.uid();
  profil record;
  kasus public.web_chat_handoff%rowtype;
begin
  select role, nama into profil from public.user_roles where user_id = pengguna limit 1;
  if pengguna is null or not found or profil.role is null
     or profil.role not in ('admin', 'manager', 'kasir') then
    raise exception 'Akun ini tidak dapat menangani chat website' using errcode = '42501';
  end if;
  if p_wa is null or p_wa !~ '^web-[a-z0-9]{10,32}$' or not exists (
    select 1 from public.wa_pesan where wa_id = p_wa and arah = 'masuk'
  ) then
    raise exception 'Percakapan website tidak ditemukan';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_wa, 7261));
  select * into kasus from public.web_chat_handoff where wa_id = p_wa;
  if p_aksi = 'ambil' then
    if kasus.petugas is not null and kasus.petugas <> pengguna then
      raise exception 'Percakapan sedang ditangani petugas lain';
    end if;
    if kasus.petugas is null then
      insert into public.web_chat_handoff as h (wa_id, petugas, nama, revisi)
      values (p_wa, pengguna, coalesce(nullif(profil.nama, ''), profil.role), 1)
      on conflict (wa_id) do update set petugas=excluded.petugas, nama=excluded.nama,
        berubah=now(), revisi=h.revisi+1 returning * into kasus;
    end if;
  elsif p_aksi in ('kembali', 'kirim') then
    if kasus.petugas is distinct from pengguna then
      raise exception 'Ambil alih percakapan sebelum melanjutkan';
    end if;
    if p_aksi = 'kembali' then
      update public.web_chat_handoff set petugas=null, nama=null, berubah=now(), revisi=revisi+1
      where wa_id=p_wa returning * into kasus;
    else
      if p_teks is null or length(btrim(p_teks)) not between 1 and 4000 then
        raise exception 'Pesan harus berisi 1–4.000 karakter';
      end if;
      insert into public.wa_pesan
        (arah, wa_id, tipe, teks, status, nomor_bisnis, sumber, wamid, waktu, raw)
      values ('keluar', p_wa, 'text', btrim(p_teks), 'dari-erp', 'web', 'web',
        'webadm-' || gen_random_uuid(), clock_timestamp(), jsonb_build_object('oleh', kasus.nama));
    end if;
  elsif p_aksi is distinct from 'status' then
    raise exception 'Aksi chat tidak dikenal';
  end if;
  if p_aksi = 'ambil' and kasus.revisi IS NOT NULL or p_aksi = 'kembali' then
    -- Deterministic ID makes repeated claim requests safe.
    insert into public.wa_pesan
      (arah, wa_id, tipe, teks, status, sumber, wamid, waktu, raw)
    values ('keluar', p_wa, 'catatan',
      case when p_aksi='ambil' then '[Keputusan] Ditangani ' || kasus.nama
           else '[Keputusan] Dikembalikan ke asisten oleh ' || coalesce(profil.nama, profil.role) end,
      'handoff-web', 'web', 'lokal-web-kendali-' || p_wa || '-' || kasus.revisi,
      kasus.berubah, jsonb_build_object('user_id', pengguna))
    on conflict (wamid) do nothing;
  end if;
  return jsonb_build_object('aktif', kasus.petugas is not null, 'milik_saya',
    coalesce(kasus.petugas = pengguna, false), 'nama', kasus.nama);
end;
$$;

revoke all on function public.imagr_web_handoff(text,text,text) from public;
grant execute on function public.imagr_web_handoff(text,text,text) to authenticated;

create function public.imagr_web_handoff_state(p_wa text)
returns table(ditangani boolean, revisi bigint)
language sql stable security definer
set search_path = ''
as $$
  select h.petugas is not null, coalesce(h.revisi, 0)
  from (select p_wa as wa_id) x left join public.web_chat_handoff h using (wa_id);
$$;
revoke all on function public.imagr_web_handoff_state(text) from public;
grant execute on function public.imagr_web_handoff_state(text) to service_role;

create function public.imagr_web_reply_if_current(p_wa text,p_revisi bigint,p_teks text,p_raw jsonb)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  kasus public.web_chat_handoff%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_wa, 7261));
  select * into kasus from public.web_chat_handoff where wa_id=p_wa;
  if kasus.petugas is not null or coalesce(kasus.revisi,0) is distinct from p_revisi then
    return false;
  end if;
  insert into public.wa_pesan
    (arah, wa_id, tipe, teks, status, sumber, wamid, waktu, raw)
  values ('keluar', p_wa, 'text', p_teks, 'bot', 'web', 'web-out-' || gen_random_uuid(), clock_timestamp(), p_raw);
  return true;
end;
$$;
revoke all on function public.imagr_web_reply_if_current(text,bigint,text,jsonb) from public;
grant execute on function public.imagr_web_reply_if_current(text,bigint,text,jsonb) to service_role;

commit;
