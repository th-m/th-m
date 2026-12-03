import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { maxDraftLabelLength } from "./draft-data";
import { isReferenceUrl, ontologyReferenceLimit, ontologyReferenceNoteLimit, ontologyReferenceUrlLimit } from "./ontology-data";
import type { OntologyReference } from "./ontology-data";

const reviewedReferences: Omit<OntologyReference, "id">[] = [
  {
    title: "Schema.org Project", url: "https://schema.org/Project",
    note: "Related definition for a planned endeavor. App Platform also tracks environment and design asset ownership.",
  },
  {
    title: "Schema.org SoftwareApplication", url: "https://schema.org/SoftwareApplication",
    note: "Describes a delivered software application.",
  },
  {
    title: "Schema.org SoftwareSourceCode", url: "https://schema.org/SoftwareSourceCode",
    note: "Describes software source code and points to its repository through codeRepository.",
  },
  {
    title: "W3C PROV-O Activity", url: "https://www.w3.org/TR/prov-o/#Activity",
    note: "Describes work that took place. It applies to executed operations.",
  },
  {
    title: "W3C PROV-O Entity", url: "https://www.w3.org/TR/prov-o/#Entity",
    note: "Provides provenance terminology for fixed artifacts such as a versioned contract document.",
  },
  {
    title: "OpenAPI Operation Object", url: "https://spec.openapis.org/oas/v3.0.3#operation-object",
    note: "Defines a single operation on an API path.",
  },
];

export function OntologyReferences({ references, onChange }: {
  references: OntologyReference[];
  onChange: (references: OntologyReference[]) => void;
}) {
  const full = references.length >= ontologyReferenceLimit;
  const selectedUrls = new Set(references.map(({ url }) => url));
  function add(reference: Omit<OntologyReference, "id">) {
    onChange([...references, { ...reference, id: crypto.randomUUID() }]);
  }

  return <section className="ontology-references" aria-label="Standards references">
    <div className="ontology-section-heading">
      <h4>Standards references</h4>
      <button className="draft-button" type="button" disabled={full} onClick={() => add({ title: "", url: "", note: "" })}>
        <Plus size={15} /> Add custom citation
      </button>
    </div>
    <label className="draft-field">Add reviewed term
      <select value="" disabled={full} onChange={(event) => {
        const reference = reviewedReferences.find(({ url }) => url === event.target.value);
        if (reference) add(reference);
      }}>
        <option value="">Choose a term</option>
        {reviewedReferences.map(({ title, url }) => <option key={url} value={url} disabled={selectedUrls.has(url)}>{title}</option>)}
      </select>
    </label>
    {references.map((reference, index) => {
      const edit = (field: "title" | "url" | "note", value: string) =>
        onChange(references.map((item) => item.id === reference.id ? { ...item, [field]: value } : item));
      return <fieldset className="ontology-reference" key={reference.id}>
        <legend>Citation {index + 1}</legend>
        <div className="ontology-section-heading">
          {isReferenceUrl(reference.url) && <a href={reference.url} target="_blank" rel="noopener noreferrer">
            {reference.title || "Open source"} <ExternalLink size={13} aria-hidden="true" />
          </a>}
          <button className="draft-button" type="button" aria-label={`Remove citation ${reference.title || index + 1}`}
            onClick={() => onChange(references.filter(({ id }) => id !== reference.id))}><Trash2 size={15} /></button>
        </div>
        <label className="draft-field">Source name
          <input value={reference.title} maxLength={maxDraftLabelLength} onChange={(event) => edit("title", event.target.value)} />
        </label>
        <label className="draft-field">Source URL
          <input type="url" value={reference.url} maxLength={ontologyReferenceUrlLimit}
            aria-invalid={!!reference.url && !isReferenceUrl(reference.url)}
            onChange={(event) => edit("url", event.target.value)} />
        </label>
        <label className="draft-field">How it applies
          <textarea rows={2} value={reference.note} maxLength={ontologyReferenceNoteLimit} onChange={(event) => edit("note", event.target.value)} />
        </label>
      </fieldset>;
    })}
  </section>;
}
