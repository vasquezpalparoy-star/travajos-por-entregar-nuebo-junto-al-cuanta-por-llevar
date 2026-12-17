-- Additive migration; only in the project hosting public.pedidos_pendientes.
begin;
create schema grafiplot_consulta_private;
revoke all on schema grafiplot_consulta_private from public, anon, authenticated;
grant usage on schema grafiplot_consulta_private to anon, authenticated;
create table grafiplot_consulta_private.enlaces (
  pedido_id uuid primary key references public.pedidos_pendientes(id) on delete cascade,
  owner_id uuid not null,
  token text not null unique
);
alter table grafiplot_consulta_private.enlaces enable row level security;
revoke all on grafiplot_consulta_private.enlaces from public, anon, authenticated;

create function grafiplot_consulta_private.gestionar(p_pedido uuid,p_accion text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_token text;
begin
  if v_uid is null or not exists(
     select 1 from public.pedidos_pendientes p where p.id=p_pedido and p.user_id=v_uid
  ) then raise exception 'Trabajo no disponible' using errcode='42501'; end if;
  if p_accion='desactivar' then
    delete from grafiplot_consulta_private.enlaces where pedido_id=p_pedido and owner_id=v_uid;
    return null;
  elsif p_accion='abrir' then
    insert into grafiplot_consulta_private.enlaces as e (pedido_id, owner_id, token)
    values(p_pedido,v_uid,replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''))
    on conflict (pedido_id) do update set token=case when e.owner_id=excluded.owner_id
        then e.token else excluded.token end, owner_id=excluded.owner_id
    returning token into v_token;
    return v_token;
  end if;
  raise exception 'Acción no válida' using errcode='22023';
end;
$$;

-- One explicit projection. No free-form notes, contact, photos or pickup code.
create function grafiplot_consulta_private.leer(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
   'estado',case when p.estado='recogido' then 'Recogido' else 'Pendiente de recojo' end,
   'total',p.total,'abono',coalesce(p.pago,0),'saldo',greatest(coalesce(p.total,0)-coalesce(p.pago,0),0),
   'detalle',coalesce(d.lineas,'[]'::jsonb))
 from grafiplot_consulta_private.enlaces e
 join public.pedidos_pendientes p on p.id=e.pedido_id and p.user_id=e.owner_id
 left join lateral (
   select jsonb_agg(jsonb_build_object('formato', f.formato,'cantidad', f.cantidad) order by f.formato) lineas
   from (
     select upper(btrim(x.item->>'name')) formato,
            sum(case when qty.val ~ '^[0-9]{1,7}$' then qty.val::integer else 0 end) cantidad
     from jsonb_array_elements(case when jsonb_typeof(p.items)='array' then p.items else '[]'::jsonb end) x(item)
     cross join lateral jsonb_array_elements_text(case when jsonb_typeof(x.item->'quantities')='array'
           then x.item->'quantities' else '[]'::jsonb end) qty(val)
     where upper(btrim(x.item->>'name')) in ('A0','A1','A2','A3','A4','A5','A6')
       and (x.item->>'mode') is distinct from 'otros'
     group by 1
   ) f where f.cantidad>0
 ) d on true
 where p_token ~ '^[0-9a-f]{64}$' and e.token=p_token and p.estado in ('pendiente','recogido');
$$;

revoke all on function grafiplot_consulta_private.gestionar(uuid,text) from public, anon, authenticated;
revoke all on function grafiplot_consulta_private.leer(text) from public, anon, authenticated;
grant execute on function grafiplot_consulta_private.gestionar(uuid,text) to authenticated;
grant execute on function grafiplot_consulta_private.leer(text) to anon, authenticated;

create function public.grafiplot_consulta_gestionar(p_pedido uuid,p_accion text) returns text
language sql security invoker set search_path = '' as $$
 select grafiplot_consulta_private.gestionar(p_pedido,p_accion);
$$;
create function public.grafiplot_consulta_leer(p_token text) returns jsonb
language sql stable security invoker set search_path = '' as $$
 select grafiplot_consulta_private.leer(p_token);
$$;
revoke all on function public.grafiplot_consulta_gestionar(uuid,text) from public, anon, authenticated;
revoke all on function public.grafiplot_consulta_leer(text) from public, anon, authenticated;
grant execute on function public.grafiplot_consulta_gestionar(uuid,text) to authenticated;
grant execute on function public.grafiplot_consulta_leer(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
