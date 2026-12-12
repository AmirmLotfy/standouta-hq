import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { q } from "@/lib/db";
import { company, docByToken, getClient, contactsOf, docClient, logDoc, tellTeam } from "@/lib/biz";
import { portalUser } from "@/lib/portal";
import { DocPaper } from "@/components/doc-paper";
import { DocClientActions } from "@/components/doc-client-actions";
import { KIND_LABEL } from "@/lib/docs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Standouta", robots: { index: false, follow: false } };

export default async function ClientDoc({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ print?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const doc = await docByToken(token);
  if (!doc) notFound();
  const staff = (await cookies()).getAll().some((c) => c.name.endsWith("better-auth.session_token"));
  if (doc.status === "draft" && !staff) notFound();

  // Count client opens (not the team's own previews).
  if (!staff && sp.print !== "1") {
    const first = !doc.first_viewed_at;
    await q(`update docs set view_count = view_count + 1, last_viewed_at = now(), first_viewed_at = coalesce(first_viewed_at, now()),
      status = case when status = 'sent' then 'viewed' else status end where id = $1`, [doc.id]);
    if (first) {
      await logDoc(doc.id, "viewed", null, null, "Client");
      const cl = doc.client_id ? await getClient(doc.client_id) : null;
      await tellTeam(doc.client_id, { title: `${cl?.name ?? "The client"} opened ${doc.number}`, body: doc.title, url: `/docs/${doc.id}`, tag: `doc-${doc.id}` }, [doc.created_by]);
    }
  }
  const [co, cl, contacts, pu] = await Promise.all([company(), doc.client_id ? getClient(doc.client_id) : null, doc.client_id ? contactsOf(doc.client_id) : [], portalUser()]);
  const signer = contacts.find((c) => c.signs_contracts) ?? contacts.find((c) => c.is_primary) ?? null;
  const ar = doc.language === "ar";
  const expired = doc.kind === "quote" && !!doc.due_date && new Date(doc.due_date + "T23:59:59+03:00") < new Date();
  const actionable = !staff && ["sent", "viewed"].includes(doc.status) && doc.kind !== "invoice" && !expired;

  return (
    <div className="min-h-dvh bg-[#d9dad3] print:bg-white">
      <DocClientActions
        token={token} kind={doc.kind} status={doc.status} lang={doc.language} actionable={actionable} expired={expired} staff={staff}
        clientName={cl?.legal_name || cl?.name || ""} items={doc.items} vat={Number(doc.vat_pct)} discount={Number(doc.discount)} currency={doc.currency}
        defaultName={pu?.name ?? signer?.name ?? ""} defaultTitle={signer?.title ?? ""} inPortal={!!pu} autoPrint={sp.print === "1"}
        title={`${ar ? KIND_LABEL[doc.kind].ar : KIND_LABEL[doc.kind].en} ${doc.number}`}
      >
        <DocPaper doc={doc} company={co} client={docClient(cl, signer)} />
      </DocClientActions>
    </div>
  );
}
