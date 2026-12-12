import { addProspect } from "@/app/actions";
import { PageHead } from "@/components/ui";

export default function NewProspect() {
  return (
    <div className="max-w-2xl">
      <PageHead title="Add a prospect" sub="Found a company worth talking to? Add it here. We check for duplicates by website." />
      <form action={addProspect} className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field name="company" label="Company" required />
        <Field name="website" label="Website" placeholder="https://" />
        <Field name="industry" label="Industry" placeholder="real-estate, restaurants-cafes, perfumes, ecommerce..." />
        <Field name="city" label="City" placeholder="Riyadh, Jeddah, Cairo..." />
        <div><label className="label">Country</label><select name="country" className="input"><option value="SA">Saudi Arabia</option><option value="EG">Egypt</option><option value="AE">UAE</option></select></div>
        <Field name="linkedin" label="LinkedIn" />
        <Field name="emails" label="Emails" placeholder="separate with commas" />
        <Field name="phones" label="Phones" placeholder="separate with commas" />
        <div className="sm:col-span-2"><label className="label">Social links</label><textarea name="socials" rows={2} className="input" placeholder="one per line" /></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="claim" defaultChecked className="accent-brand" /> Assign it to me</label>
        <button className="btn-primary sm:col-span-2">Add and open</button>
      </form>
    </div>
  );
}
function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div><label className="label">{label}</label><input name={name} className="input" {...rest} /></div>;
}
