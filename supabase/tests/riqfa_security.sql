-- Synthetic identities only; all data is rolled back.
begin;
insert into auth.users(id,email,aud,role) values
 ('99110000-0000-4000-8000-000000000001','riqfa-test-a@example.invalid','authenticated','authenticated'),
 ('99110000-0000-4000-8000-000000000002','riqfa-test-b@example.invalid','authenticated','authenticated'),
 ('99110000-0000-4000-8000-000000000003','riqfa-test-c@example.invalid','authenticated','authenticated');

do $$
begin
 if has_table_privilege('anon','public.riqfa_profiles','select')
 or has_table_privilege('authenticated','public.riqfa_profiles','select')
 or has_table_privilege('authenticated','public.riqfa_friendships','insert')
 or has_function_privilege('anon','public.riqfa_network()','execute') then
  raise exception 'Unsafe grants';
 end if;
end $$;
set local role authenticated;
do $$
declare
 a uuid:='99110000-0000-4000-8000-000000000001';
 b uuid:='99110000-0000-4000-8000-000000000002';
 c uuid:='99110000-0000-4000-8000-000000000003';
 friend_code uuid; group_code uuid; revoked_code uuid; group_id uuid;
 result jsonb; denied boolean;
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false)::text,true);
 perform public.riqfa_set_profile('اختبار أ');
 friend_code:=public.riqfa_make_invite();
 group_id:=public.riqfa_create_group('اختبار مجموعة');
 group_code:=public.riqfa_make_invite(group_id);
 revoked_code:=public.riqfa_make_invite();
 if not public.riqfa_revoke_invite(revoked_code) then raise exception 'Revocation failed'; end if;
 result:=public.riqfa_network();
 if result->>'profile_name'<>'اختبار أ' or jsonb_array_length(result->'groups')<>1 or jsonb_array_length(result->'friends')<>0 then raise exception 'Owner data invalid'; end if;

 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',false)::text,true);
 perform public.riqfa_set_profile('اختبار ب');
 result:=public.riqfa_network();
 if jsonb_array_length(result->'groups')<>0 or jsonb_array_length(result->'friends')<>0 or jsonb_array_length(result->'invites')<>0 then raise exception 'Isolation failed'; end if;
 if public.riqfa_redeem_invite(friend_code)<>'friend' or public.riqfa_redeem_invite(group_code)<>'group' then raise exception 'Invite redemption failed'; end if;
 result:=public.riqfa_network();
 if jsonb_array_length(result->'groups')<>1 or jsonb_array_length(result->'friends')<>1
 or result->'groups'->0->>'owner'<>'false' then raise exception 'Friend/group visibility failed'; end if;
 denied:=false; begin perform public.riqfa_make_invite(group_id); exception when others then denied:=true; end;
 if not denied then raise exception 'Nonowner can issue group invite'; end if;
 denied:=false; begin perform public.riqfa_remove_member(group_id,a); exception when others then denied:=true; end;
 if not denied then raise exception 'Nonowner can remove member'; end if;

 perform set_config('request.jwt.claim.sub',c::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated','is_anonymous',false)::text,true);
 perform public.riqfa_set_profile('اختبار ج');
 denied:=false; begin perform public.riqfa_redeem_invite(friend_code); exception when others then denied:=true; end;
 if not denied then raise exception 'Used invite reusable'; end if;
 denied:=false; begin perform public.riqfa_redeem_invite(group_code); exception when others then denied:=true; end;
 if not denied then raise exception 'Used group invite reusable'; end if;
 denied:=false; begin perform public.riqfa_redeem_invite(revoked_code); exception when others then denied:=true; end;
 if not denied then raise exception 'Revoked invite reusable'; end if;
 result:=public.riqfa_network();
 if jsonb_array_length(result->'groups')<>0 or jsonb_array_length(result->'friends')<>0 then raise exception 'Unrelated user sees data'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated','is_anonymous',true)::text,true);
 denied:=false; begin perform public.riqfa_network(); exception when others then denied:=true; end;
 if not denied then raise exception 'Anonymous auth can access RPC'; end if;

 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',false)::text,true);
 if not public.riqfa_remove_friend(b) or not public.riqfa_remove_member(group_id,b) then raise exception 'Removal failed'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',false)::text,true);
 result:=public.riqfa_network();
 if jsonb_array_length(result->'groups')<>0 or jsonb_array_length(result->'friends')<>0 then raise exception 'Revoked membership still visible'; end if;
end $$;
reset role;
select 'PASS: RPC consent, account isolation, anonymous denial, one-use/revoked invites and member removal' as result;
rollback;
