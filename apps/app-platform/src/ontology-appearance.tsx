import type { CSSProperties } from "react";
import { useState } from "react";
import { GraphGlyph, infrastructurePalette } from "./graph-chrome";
import { isEntityColor } from "./ontology-data";
import type { OntologyEntity } from "./ontology-data";
import { IconPickerControl, useTablerIndex } from "./table-icon-picker";

type Catalog = ReturnType<typeof useTablerIndex>;

export function EntityAppearance({ entity, catalog, icon, queryKey, onChange }: {
  entity: OntologyEntity;
  catalog: Catalog;
  icon: string;
  queryKey: string;
  onChange: (next: OntologyEntity) => void;
}) {
  const [colorInput, setColorInput] = useState(entity.color ?? "");
  function changeIcon(iconId?: string) {
    const { iconId: previous, ...rest } = entity;
    if (iconId !== previous) onChange(iconId ? { ...rest, iconId } : rest);
  }
  function changeColor(color?: string) {
    const { color: previous, ...rest } = entity;
    setColorInput(color ?? "");
    if (color !== previous) onChange(color ? { ...rest, color } : rest);
  }
  const invalidColor = colorInput.length > 0 && !isEntityColor(colorInput);
  return <section className="ontology-appearance" aria-label="Entity appearance">
    <div className="ontology-section-heading"><h4>Appearance</h4></div>
    <div className="ontology-icon-control">
      <span><GraphGlyph id={icon} /> {entity.iconId ? "Custom icon" : "Automatic icon"}</span>
      <IconPickerControl subject={entity} kind="entity" icon={icon} queryKey={queryKey} catalog={catalog} onChoose={changeIcon} />
    </div>
    <fieldset className="ontology-colors">
      <legend>Color</legend>
      <div className="ontology-swatches">
        <button className="draft-button ontology-swatch" type="button" aria-pressed={!entity.color}
          onClick={() => changeColor()}>Neutral</button>
        {infrastructurePalette.map(({ label, color }) => <button key={label}
          className="draft-button ontology-swatch" type="button"
          style={{ "--graph-tone": color } as CSSProperties}
          aria-pressed={entity.color?.toLowerCase() === color} onClick={() => changeColor(color)}>{label}</button>)}
      </div>
      <div className="draft-field"><span>Custom color</span>
        <span className="ontology-custom-fields">
          <input type="color" aria-label="Pick custom color" value={entity.color ?? "#a6bad7"}
            onChange={(event) => changeColor(event.target.value)} />
          <input aria-label="Hex color" value={colorInput} spellCheck={false} maxLength={7} placeholder="#a6bad7"
            aria-invalid={invalidColor}
            onBlur={() => setColorInput(entity.color ?? "")}
            onChange={(event) => {
              const color = event.target.value;
              if (isEntityColor(color)) changeColor(color.toLowerCase());
              else setColorInput(color);
            }} />
        </span>
      </div>
      {invalidColor && <p className="ontology-hint">Enter a six-digit hex color, such as #74d7ec.</p>}
    </fieldset>
  </section>;
}
