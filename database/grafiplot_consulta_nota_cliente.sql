-- Apply after grafiplot_consulta_trabajo.sql, on the orders project only.
begin;
set local lock_timeout='3s';
alter table grafiplot_consulta_private.enlaces
 add column nota_cliente text not null default '' check (char_length(nota_cliente)<=240);

create function grafiplot_consulta_private.guardar_nota(p_pedido uuid,p_nota text) returns text
language plpgsql security definer set search_path='' as $$
declare v_token text; v_nota text := btrim(coalesce(p_nota,''));
begin
 if auth.uid() is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
 if char_length(v_nota)>240 then raise exception 'La nota admite hasta 240 caracteres' using errcode='22023'; end if;
 v_token:=grafiplot_consulta_private.gestionar(p_pedido,'abrir');
 update grafiplot_consulta_private.enlaces set nota_cliente=v_nota
  where pedido_id=p_pedido and owner_id=auth.uid() and token=v_token;
 return v_token;
end;
$$;
revoke all on function grafiplot_consulta_private.guardar_nota(uuid,text) from public, anon, authenticated;
grant execute on function grafiplot_consulta_private.guardar_nota(uuid,text) to authenticated;

create function public.grafiplot_consulta_nota(p_pedido uuid,p_nota text) returns text
language sql security invoker set search_path='' as $$
 select grafiplot_consulta_private.guardar_nota(p_pedido,p_nota);
$$;
revoke all on function public.grafiplot_consulta_nota(uuid,text) from public, anon, authenticated;
grant execute on function public.grafiplot_consulta_nota(uuid,text) to authenticated;

create function grafiplot_consulta_private.leer_con_nota(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select (select grafiplot_consulta_private.leer(p_token))
       || case when e.nota_cliente='' then '{}'::jsonb else jsonb_build_object('nota_cliente',e.nota_cliente) end
  from grafiplot_consulta_private.enlaces e where e.token=p_token and p_token ~ '^[0-9a-f]{64}$';
$$;
revoke all on function grafiplot_consulta_private.leer_con_nota(text) from public, anon, authenticated;
grant execute on function grafiplot_consulta_private.leer_con_nota(text) to anon, authenticated;
create or replace function public.grafiplot_consulta_leer(p_token text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select grafiplot_consulta_private.leer_con_nota(p_token);
$$;

do $$ begin
 if has_function_privilege('anon','public.grafiplot_consulta_nota(uuid,text)','EXECUTE')
 or has_table_privilege('anon','grafiplot_consulta_private.enlaces','SELECT')
 or not has_function_privilege('anon','public.grafiplot_consulta_leer(text)','EXECUTE')
 then raise exception 'Permisos inesperados'; end if;
end $$;
notify pgrst,'reload schema';
commit;
