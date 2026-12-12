import { q, one } from "@/lib/db";
import type { PortalUser } from "@/lib/portal";

export const portalProjects = (u: PortalUser) => q<{ id: string; name: string; summary: string | null; status: string; due_on: string | null; done: number; total: number; am_name: string | null; am_email: string | null }>(`
  select p.id, p.name, p.summary, p.status, p.due_on, m.full_name am_name, coalesce(m.send_as, m.email) am_email,
    (select count(*)::int from project_milestones x where x.project_id = p.id and x.visible_to_client and x.done_at is not null) done,
    (select count(*)::int from project_milestones x where x.project_id = p.id and x.visible_to_client) total
  from projects p left join members m on m.user_id = p.account_manager_id
  where p.client_id = $1 and p.visible_to_client order by p.status = 'delivered', p.created_at desc`, [u.client_id]);

export const portalProject = (u: PortalUser, id: string) => one<{ id: string; name: string; summary: string | null; status: string; starts_on: string | null; due_on: string | null; am_name: string | null }>(
  "select p.id, p.name, p.summary, p.status, p.starts_on, p.due_on, m.full_name am_name from projects p left join members m on m.user_id = p.account_manager_id where p.id = $1 and p.client_id = $2 and p.visible_to_client", [id, u.client_id]);

export const portalUpdates = (u: PortalUser, projectId?: string) => q<{ id: string; body: string; link: string | null; created_at: string; author: string | null; color: string | null; project: string; project_id: string }>(`
  select up.id, up.body, up.link, up.created_at, m.full_name author, m.color, p.name project, p.id project_id from project_updates up join projects p on p.id = up.project_id left join members m on m.user_id = up.author_id
  where p.client_id = $1 and p.visible_to_client and up.visible_to_client ${projectId ? "and p.id = $2" : ""} order by up.created_at desc limit 30`, projectId ? [u.client_id, projectId] : [u.client_id]);

export const portalDocs = (u: PortalUser) => q<{ id: string; kind: string; number: string; title: string; status: string; currency: string; items: unknown; discount: number; vat_pct: number; due_date: string | null; public_token: string; paid_amount: number; created_at: string }>(
  "select id, kind, number, title, status, currency, items, discount, vat_pct, due_date, public_token, paid_amount, created_at from docs where client_id = $1 and status not in ('draft','void') order by created_at desc", [u.client_id]);

export const accountManager = (u: PortalUser) => one<{ name: string; email: string; title: string | null; color: string }>(
  "select m.full_name name, coalesce(m.send_as, m.email) email, m.title, m.color from clients c join members m on m.user_id = c.account_manager_id where c.id = $1", [u.client_id]);
