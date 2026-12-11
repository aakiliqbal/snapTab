type WidgetSettingsSectionProps = {
  changeWidgetOpacity: (value: number) => void;
  widgetOpacity: number;
};

export function WidgetSettingsSection({ changeWidgetOpacity, widgetOpacity }: WidgetSettingsSectionProps) {
  return (
    <section className="settings-group" id="settings-section-widgets" aria-labelledby="settings-widgets-title">
      <h2 id="settings-widgets-title">Widgets</h2>
      <label>
        <span>Widget translucency</span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={widgetOpacity}
          onChange={(event) => changeWidgetOpacity(Number(event.target.value))}
        />
      </label>
      <p className="launcher-message">
        Sets every widget's translucency now. You can adjust widgets individually afterward.
      </p>
    </section>
  );
}
