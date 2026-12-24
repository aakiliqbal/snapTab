import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { WidgetVisualSettings } from "../../domain/canvas";
import type { WidgetManifest, WidgetSettingField } from "../../domain/widgetContract";
import { RangeRow, WidgetVisualControls } from "./WidgetContextMenuControls";

const DEFAULT_SWATCHES = [
  "#f8fafc",
  "#94a3b8",
  "#0f172a",
  "#f87171",
  "#fb923c",
  "#fde68a",
  "#4ade80",
  "#2dd4bf",
  "#7dd3fc",
  "#60a5fa",
  "#a78bfa",
  "#f472b6"
];

type SchemaSettingsFormProps = {
  manifest: WidgetManifest;
  enabled: boolean;
  settings: Record<string, unknown> & { visual: WidgetVisualSettings };
  onToggleEnabled: (enabled: boolean) => void;
  onChangeSetting: (key: string, value: unknown) => void;
  onAction?: (actionId: string) => void;
};

export function SchemaSettingsForm({
  manifest,
  enabled,
  settings,
  onToggleEnabled,
  onChangeSetting,
  onAction
}: SchemaSettingsFormProps) {
  return (
    <>
      <header className="widget-context-header">
        <span>{manifest.runtime === "iframe" ? "Web Widget" : "Widget"}</span>
        <strong>{manifest.name}</strong>
      </header>
      <label className="context-toggle-row">
        <span>Enabled</span>
        <input checked={enabled} onChange={(event) => onToggleEnabled(event.target.checked)} type="checkbox" />
      </label>

      {manifest.settingsSchema.map((field) => {
        if (field.when && settings[field.when.field] !== field.when.equals) {
          return null;
        }

        return (
          <SettingFieldControl
            field={field}
            key={field.key}
            onAction={onAction}
            onChange={(value) => onChangeSetting(field.key, value)}
            value={settings[field.key]}
          />
        );
      })}

      <WidgetVisualControls
        onChange={(visual) => onChangeSetting("visual", visual)}
        visual={settings.visual}
      />
    </>
  );
}

function SettingFieldControl({
  field,
  value,
  onChange,
  onAction
}: {
  field: WidgetSettingField;
  value: unknown;
  onChange: (value: unknown) => void;
  onAction?: (actionId: string) => void;
}) {
  switch (field.type) {
    case "toggle":
      return (
        <label className="context-toggle-row">
          <span>{field.label}</span>
          <input
            checked={typeof value === "boolean" ? value : field.defaultValue}
            onChange={(event) => onChange(event.target.checked)}
            type="checkbox"
          />
        </label>
      );
    case "select":
      return (
        <label>
          <span>{field.label}</span>
          <select
            value={String(value ?? field.defaultValue)}
            onChange={(event) => onChange(event.target.value)}
          >
            {field.options.map((option) => (
              <option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      );
    case "range":
      return (
        <RangeRow
          label={field.label}
          max={field.max}
          min={field.min}
          onChange={(next) => onChange(next)}
          step={field.step ?? 1}
          suffix={field.suffix ?? ""}
          value={typeof value === "number" && Number.isFinite(value) ? value : field.defaultValue}
        />
      );
    case "number":
      return (
        <label>
          <span>{field.label}</span>
          <input
            max={field.max}
            min={field.min}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isFinite(next)) onChange(next);
            }}
            step={field.step ?? "any"}
            type="number"
            value={typeof value === "number" && Number.isFinite(value) ? value : field.defaultValue}
          />
        </label>
      );
    case "text":
    case "url":
    case "timezone":
      return (
        <label>
          <span>{field.label}</span>
          <input
            maxLength={field.type === "timezone" ? 80 : field.maxLength}
            onChange={(event) => onChange(event.target.value)}
            placeholder={field.type === "timezone" ? "auto (e.g. Asia/Kolkata)" : field.placeholder}
            type={field.type === "url" ? "url" : "text"}
            value={typeof value === "string" ? value : field.defaultValue}
          />
        </label>
      );
    case "color": {
      const currentColor = typeof value === "string" && value ? value : field.defaultValue;
      const palette = field.palette && field.palette.length > 0 ? field.palette : DEFAULT_SWATCHES;
      return (
        <div className="schema-color-field">
          <div className="context-color-row">
            <span>{field.label}</span>
            <input
              aria-label={`${field.label} colour`}
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(currentColor) ? currentColor : "#f8fafc"}
              onChange={(event) => onChange(event.target.value)}
            />
          </div>
          <div className="context-palette-swatches">
            {palette.map((swatch) => (
              <button
                aria-label={`Use ${swatch} for ${field.label}`}
                className={`context-palette-swatch${currentColor.toLowerCase() === swatch.toLowerCase() ? " active" : ""}`}
                key={swatch}
                onClick={() => onChange(swatch)}
                style={{ backgroundColor: swatch }}
                type="button"
              />
            ))}
          </div>
        </div>
      );
    }
    case "list":
      return (
        <ListSettingControl
          field={field}
          items={Array.isArray(value) ? (value as Array<Record<string, unknown>>) : field.defaultValue}
          onChange={onChange}
        />
      );
    case "action":
      return (
        <button
          className="context-action-button"
          onClick={() => onAction?.(field.actionId)}
          type="button"
        >
          <span>{field.buttonLabel}</span>
        </button>
      );
    default:
      return null;
  }
}

function ListSettingControl({
  field,
  items,
  onChange
}: {
  field: Extract<WidgetSettingField, { type: "list" }>;
  items: Array<Record<string, unknown>>;
  onChange: (value: Array<Record<string, unknown>>) => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    const newItem: Record<string, unknown> = {
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    };
    for (const subField of field.itemFields) {
      const raw = (draft[subField.key] ?? "").trim();
      if (subField.required && !raw) {
        return;
      }
      newItem[subField.key] = raw;
    }
    if (field.maxItems && items.length >= field.maxItems) {
      return;
    }
    onChange([...items, newItem]);
    setDraft({});
  }

  return (
    <div className="schema-list-field">
      <span className="schema-list-title">{field.label}</span>
      {items.length > 0 ? (
        <div className="schema-list-items">
          {items.map((item, idx) => {
            const label = String(item.title ?? item.url ?? item.id ?? `Item ${idx + 1}`);
            return (
              <div className="schema-list-item" key={String(item.id ?? idx)}>
                <span>{label}</span>
                <button
                  aria-label={`Remove ${label}`}
                  className="icon-button"
                  onClick={() => onChange(items.filter((_, itemIdx) => itemIdx !== idx))}
                  type="button"
                >
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
      <form className="schema-list-add" onSubmit={handleAdd}>
        {field.itemFields.map((subField) => (
          <input
            key={subField.key}
            onChange={(event) => setDraft((curr) => ({ ...curr, [subField.key]: event.target.value }))}
            placeholder={subField.placeholder ?? subField.label}
            required={subField.required}
            type={subField.type === "url" ? "url" : "text"}
            value={draft[subField.key] ?? ""}
          />
        ))}
        <button className="context-action-button" type="submit">
          <Plus size={12} aria-hidden="true" />
          <span>Add {field.itemLabel ?? "item"}</span>
        </button>
      </form>
    </div>
  );
}
