import type { AgreementText } from "@/lib/agreement-text";

// The agreement's full text for reading on screen (the form, ข้อตกลงของฉัน).
// The PDF lays the same text out itself.
export default function AgreementTextBody({ text }: { text: AgreementText }) {
  return (
    <div className="flex flex-col gap-2">
      {text.preamble.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {text.sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-1.5">
          <h2 className="mt-2 font-bold">{s.title}</h2>
          {s.clauses.map((c) => (
            <p key={c.text} className={c.example ? "rounded-md bg-sunken px-2.5 py-1.5" : undefined}>
              {c.lead && <b>{c.lead} </b>}
              {c.text}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
