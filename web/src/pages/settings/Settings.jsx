import { useState, useEffect } from "react";
import { Folder, HelpCircle, ChevronDown, Keyboard, Crown } from "lucide-react";
import ShortcutsModal from "./ShortcutsModal";
import HelpModal from "./HelpModal";
import Paywall from "../paywall/Paywall";
import { useLicense } from "../../contexts/LicenseContext";
import { MONETIZATION_ENABLED } from "../../config/features";
import { useTranslation } from "react-i18next";
import NumberField from "../../components/ui/number-field";
import { usePlugins } from "@/core/plugins/PluginProvider";
import { isPluginEnabled } from "@/core/plugins/types";

const Settings = () => {
  const { t } = useTranslation();
  const { licenseState } = useLicense();
  const { descriptors, runtimeState, ready: pluginsReady } = usePlugins();
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [settings, setSettings] = useState({
    theme: "system",
    storagePath: "",
    language: "system",
    systemFontSize: 16,
    noteFontSize: 16,
    nodeSpacing: "normal",
    nodeDisplayMode: "simple",
    nodeNameTruncate: false,
    nodeWidth: 140,
    defaultExpandLevels: 3,
    deleteMode: "trash",
    trashRetentionDays: 30,
  });
  const [version, setVersion] = useState("");
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [pendingPermanent, setPendingPermanent] = useState(false);

  useEffect(() => {
    loadSettings();
    loadVersion();
  }, []);

  const loadSettings = async () => {
    const s = await window.api.getSettings();
    setSettings(s);
  };

  const loadVersion = () => {
    if (window.api.getVersion) {
      setVersion(window.api.getVersion());
    } else {
      setVersion("1.0.0");
    }
  };

  const handleThemeChange = async (theme) => {
    setSettings((prev) => ({ ...prev, theme }));
    await window.api.saveSettings({ theme });
    applyTheme(theme);
  };

  const applyTheme = (theme) => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "light") {
      root.classList.remove("dark");
    } else {
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)",
      ).matches;
      if (prefersDark) {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    }
  };

  const handleStorageChange = async () => {
    const dir = await window.api.selectDirectory();
    if (dir) {
      setSettings((prev) => ({ ...prev, storagePath: dir }));
      await window.api.saveSettings({ storagePath: dir });
    }
  };

  const handleLanguageChange = async (value) => {
    setSettings((prev) => ({ ...prev, language: value }));
    await window.api.saveSettings({ language: value });
    setLangDropdownOpen(false);
  };

  // 以下三个 "Size/Retention" 回调接收的是 NumberField 已夹取后的数字
  const handleSystemFontSizeChange = async (num) => {
    setSettings((prev) => ({ ...prev, systemFontSize: num }));
    document.documentElement.style.fontSize = num + 'px';
    await window.api.saveSettings({ systemFontSize: num });
  };

  const handleNoteFontSizeChange = async (num) => {
    setSettings((prev) => ({ ...prev, noteFontSize: num }));
    await window.api.saveSettings({ noteFontSize: num });
  };

  const handleNodeSpacingChange = async (value) => {
    setSettings((prev) => ({ ...prev, nodeSpacing: value }));
    await window.api.saveSettings({ nodeSpacing: value });
  };
  const handleNodeDisplayModeChange = async (value) => {
    setSettings((prev) => ({ ...prev, nodeDisplayMode: value }));
    await window.api.saveSettings({ nodeDisplayMode: value });
  };
  const handleNodeNameTruncateChange = async (value) => {
    setSettings((prev) => ({ ...prev, nodeNameTruncate: value }));
    await window.api.saveSettings({ nodeNameTruncate: value });
  };
  const handleNodeWidthChange = async (num) => {
    setSettings((prev) => ({ ...prev, nodeWidth: num }));
    await window.api.saveSettings({ nodeWidth: num });
  };
  const handleDefaultExpandLevelsChange = async (num) => {
    setSettings((prev) => ({ ...prev, defaultExpandLevels: num }));
    await window.api.saveSettings({ defaultExpandLevels: num });
  };

  const handleEditorWidthModeChange = async (value) => {
    setSettings((prev) => ({ ...prev, editorWidthMode: value }));
    await window.api.saveSettings({ editorWidthMode: value });
  };

  const handleShowBacklinksChange = async (value) => {
    setSettings((prev) => ({ ...prev, showBacklinks: value }));
    await window.api.saveSettings({ showBacklinks: value });
  };

  const handlePluginToggle = async (id, enabled) => {
    const nextPlugins = { ...(settings.plugins || {}), [id]: enabled };
    setSettings((prev) => ({ ...prev, plugins: nextPlugins }));
    await window.api.saveSettings({ plugins: nextPlugins });
  };

  const handleDeleteModeChange = async (value) => {
    if (value === "permanent") {
      setPendingPermanent(true);
      return;
    }
    setSettings((prev) => ({ ...prev, deleteMode: value }));
    await window.api.saveSettings({ deleteMode: value });
  };

  const confirmPermanent = async () => {
    setPendingPermanent(false);
    setSettings((prev) => ({ ...prev, deleteMode: "permanent" }));
    await window.api.saveSettings({ deleteMode: "permanent" });
  };

  const handleTrashRetentionChange = async (num) => {
    setSettings((prev) => ({ ...prev, trashRetentionDays: num }));
    await window.api.saveSettings({ trashRetentionDays: num });
  };

  const languages = [
    { value: "system", label: t("settings.language.system") },
    { value: "zh-CN", label: t("settings.language.zhCN") },
    { value: "en", label: t("settings.language.english") },
  ];

  const themeLabels = {
    light: t("settings.theme.light"),
    dark: t("settings.theme.dark"),
    system: t("settings.theme.system"),
  };

  const getLicenseLabel = () => {
    switch (licenseState) {
      case 'trial':
        return t("settings.license.trial");
      case 'permanent':
        return t("settings.license.permanent");
      case 'expired':
        return t("settings.license.expired");
      default:
        return t("settings.license.loading");
    }
  };

  const canPurchase = licenseState === 'trial' || licenseState === 'expired';

  const sectionStyle = {
    width: "100%",
    border: "1px solid var(--border)",
    borderRadius: 8,
    padding: 20,
    marginBottom: 16,
    boxSizing: "border-box",
  };

  const rowStyle = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 0",
    borderBottom: "1px solid var(--border)",
  };

  const labelStyle = {
    fontSize: 14,
    color: "var(--text-primary)",
  };

  const controlStyle = {
    display: "flex",
    alignItems: "center",
    gap: 12,
  };

  return (
    <div
      style={{
        width: "90vw",
        height: "94vh",
        display: "flex",
        justifyContent: "center",
        padding: "32px 24px",
        boxSizing: "border-box",
        overflow: "auto",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 850,
        }}
      >
        <h1 style={{ fontSize: 24, marginBottom: 24 }}>{t("settings.title")}</h1>

        {/* Basic Info Section */}
        <div style={sectionStyle}>
          <h3 style={{ marginBottom: 12 }}>{t("settings.sections.basic")}</h3>

          <div style={rowStyle}>
            <span style={labelStyle}>{t("settings.theme.label")}</span>
            <div style={controlStyle}>
              {["light", "dark", "system"].map((mode) => (
                <button
                  key={mode}
                  onClick={() => handleThemeChange(mode)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.theme === mode
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.theme === mode ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                    textTransform: "capitalize",
                  }}
                >
                  {themeLabels[mode]}
                </button>
              ))}
            </div>
          </div>

          <div style={{ ...rowStyle, borderBottom: "none" }}>
            <span style={labelStyle}>{t("settings.storage.label")}</span>
            <div style={controlStyle}>
              <span
                style={{
                  color: "var(--text-secondary)",
                  fontSize: 13,
                  maxWidth: 200,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {settings.storagePath || t("common.notSet")}
              </span>
              <button
                onClick={handleStorageChange}
                data-tutorial-id="change-storage-directory"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "6px 10px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--bg-primary)",
                  color: "var(--text-primary)",
                  cursor: "pointer",
                  fontSize: 13,
                }}
              >
                <Folder size={14} />
                {t("settings.storage.change")}
              </button>
            </div>
          </div>
        </div>

        {/* System Settings Section */}
        <div style={sectionStyle}>
          <h3 style={{ marginBottom: 12 }}>{t("settings.sections.systemSettings")}</h3>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.systemFontSize.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.systemFontSize.hint")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <NumberField
                min={12}
                max={32}
                fallback={16}
                value={settings.systemFontSize ?? 16}
                onCommit={handleSystemFontSizeChange}
                style={{
                  width: 56,
                  padding: "4px 8px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--bg-primary)",
                  color: "var(--text-primary)",
                  fontSize: 14,
                  textAlign: "center",
                }}
              />
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>px</span>
            </div>
          </div>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.nodeSpacing.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.nodeSpacing.hint")}
              </div>
            </div>
            <div style={controlStyle}>
              {(["compact", "normal", "loose"]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => handleNodeSpacingChange(mode)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.nodeSpacing === mode
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.nodeSpacing === mode ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {t(`settings.nodeSpacing.${mode}`)}
                </button>
              ))}
            </div>
          </div>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.defaultExpandLevels.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.defaultExpandLevels.hint")}
              </div>
            </div>
            <NumberField
              min={2}
              max={6}
              fallback={3}
              value={settings.defaultExpandLevels ?? 3}
              onCommit={handleDefaultExpandLevelsChange}
              style={{
                width: 56,
                padding: "4px 8px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: "var(--bg-primary)",
                color: "var(--text-primary)",
                fontSize: 14,
                textAlign: "center",
              }}
            />
          </div>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.nodeDisplayMode.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.nodeDisplayMode.hint")}
              </div>
            </div>
            <div style={controlStyle}>
              {["simple", "rich"].map((mode) => (
                <button
                  key={mode}
                  onClick={() => handleNodeDisplayModeChange(mode)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.nodeDisplayMode === mode
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.nodeDisplayMode === mode ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {t(`settings.nodeDisplayMode.${mode}`)}
                </button>
              ))}
            </div>
          </div>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.nodeWidth.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.nodeWidth.hint")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <NumberField
                min={100}
                max={240}
                fallback={140}
                value={settings.nodeWidth ?? 140}
                onCommit={handleNodeWidthChange}
                style={{
                  width: 56,
                  padding: "4px 8px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--bg-primary)",
                  color: "var(--text-primary)",
                  fontSize: 14,
                  textAlign: "center",
                }}
              />
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>px</span>
            </div>
          </div>

          <div style={{ ...rowStyle, borderBottom: "none" }}>
            <div>
              <span style={labelStyle}>{t("settings.nodeNameTruncate.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.nodeNameTruncate.hint")}
              </div>
            </div>
            <div style={controlStyle}>
              {[
                { label: t("settings.nodeNameTruncate.on"), value: true },
                { label: t("settings.nodeNameTruncate.off"), value: false },
              ].map(({ label, value }) => (
                <button
                  key={label}
                  onClick={() => handleNodeNameTruncateChange(value)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.nodeNameTruncate === value
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.nodeNameTruncate === value ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Editor Settings Section */}
        <div style={sectionStyle}>
          <h3 style={{ marginBottom: 12 }}>{t("settings.sections.editor")}</h3>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.editorWidthMode.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.editorWidthMode.hint")}
              </div>
            </div>
            <div style={controlStyle}>
              {(["constrained", "expanded"]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => handleEditorWidthModeChange(mode)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.editorWidthMode === mode
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.editorWidthMode === mode ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {mode === "constrained"
                    ? t("settings.editorWidthMode.constrained")
                    : t("settings.editorWidthMode.expanded")}
                </button>
              ))}
            </div>
          </div>

          <div style={rowStyle}>
            <div>
              <span style={labelStyle}>{t("settings.backlinks.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.backlinks.hint")}
              </div>
            </div>
            <div style={controlStyle}>
              {[
                { label: t("settings.backlinks.show"), value: true },
                { label: t("settings.backlinks.hide"), value: false },
              ].map(({ label, value }) => (
                <button
                  key={label}
                  onClick={() => handleShowBacklinksChange(value)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.showBacklinks === value
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.showBacklinks === value ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ ...rowStyle, borderBottom: "none" }}>
            <div>
              <span style={labelStyle}>{t("settings.noteFontSize.label")}</span>
              <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                {t("settings.noteFontSize.hint")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <NumberField
                min={12}
                max={32}
                fallback={16}
                value={settings.noteFontSize ?? 16}
                onCommit={handleNoteFontSizeChange}
                style={{
                  width: 56,
                  padding: "4px 8px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--bg-primary)",
                  color: "var(--text-primary)",
                  fontSize: 14,
                  textAlign: "center",
                }}
              />
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>px</span>
            </div>
          </div>

          {/* Heading ratio preview */}
          <div style={{
            marginTop: 12,
            padding: "10px 12px",
            background: "var(--bg-secondary)",
            borderRadius: 6,
            fontSize: 12,
            color: "var(--text-secondary)",
            lineHeight: 1.8,
          }}>
            <div style={{ fontWeight: 600, marginBottom: 4, color: "var(--text-primary)" }}>
              {t("settings.headingRatios.title")}
            </div>
            {["h1", "h2", "h3", "h4", "h5", "h6"].map((h, i) => (
              <div key={h}>
                {t(`settings.headingRatios.${h}`)}
                <span style={{ color: "var(--link-color)" }}>
                  {' '}({((settings.noteFontSize ?? 16) * [2, 1.75, 1.5, 1.25, 1.125, 1][i]).toFixed(1)}px)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Plugin Settings Section */}
        <div style={sectionStyle}>
          <h3 style={{ marginBottom: 12 }}>{t("settings.sections.plugins")}</h3>
          {!pluginsReady ? (
            <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
              {t("settings.plugins.status.loading")}
            </div>
          ) : descriptors.length === 0 ? (
            <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>
              {t("settings.plugins.empty")}
            </div>
          ) : descriptors.map((plugin, index) => {
            const enabled = isPluginEnabled(plugin, settings.plugins);
            const state = runtimeState[plugin.id];
            const name = plugin.manifest.nameKey
              ? t(plugin.manifest.nameKey)
              : (plugin.manifest.name || plugin.id);
            const description = plugin.manifest.descriptionKey
              ? t(plugin.manifest.descriptionKey)
              : plugin.manifest.description;
            const blocked = state?.status === "incompatible" || plugin.status === "incompatible";
            return (
              <div
                key={plugin.id}
                style={{
                  ...rowStyle,
                  borderBottom: index === descriptors.length - 1 ? "none" : rowStyle.borderBottom,
                }}
              >
                <div>
                  <span style={labelStyle}>{name}</span>
                  <span style={{
                    marginLeft: 8,
                    padding: "1px 6px",
                    borderRadius: 4,
                    fontSize: 11,
                    border: "1px solid var(--border)",
                    color: "var(--text-secondary)",
                  }}>
                    {t(`settings.plugins.origin.${plugin.origin}`)}
                  </span>
                  {description && (
                    <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                      {description}
                    </div>
                  )}
                  {state?.status === "error" && (
                    <div style={{ color: "#e06c75", fontSize: 12, marginTop: 2 }}>
                      {t("settings.plugins.status.error")}{state.error ? `: ${state.error}` : ""}
                    </div>
                  )}
                  {blocked && (
                    <div style={{ color: "#e06c75", fontSize: 12, marginTop: 2 }}>
                      {t("settings.plugins.status.incompatible")}
                      {plugin.reason ? `: ${plugin.reason}` : ""}
                    </div>
                  )}
                </div>
                <div style={controlStyle}>
                  {[
                    { label: t("settings.plugins.enabled"), value: true },
                    { label: t("settings.plugins.disabled"), value: false },
                  ].map(({ label, value }) => (
                    <button
                      key={label}
                      disabled={blocked}
                      onClick={() => handlePluginToggle(plugin.id, value)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 6,
                        border: "1px solid var(--border)",
                        background: enabled === value ? "var(--link-color)" : "var(--bg-primary)",
                        color: enabled === value ? "var(--link-color-contrast)" : "var(--text-primary)",
                        cursor: blocked ? "not-allowed" : "pointer",
                        opacity: blocked ? 0.5 : 1,
                        fontSize: 13,
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Delete Settings Section */}
        <div style={sectionStyle}>
          <h3 style={{ marginBottom: 12 }}>{t("settings.sections.deleteSettings")}</h3>

          <div style={settings.deleteMode === "trash" ? rowStyle : { ...rowStyle, borderBottom: "none" }}>
            <span style={labelStyle}>{t("settings.deleteMode.label")}</span>
            <div style={controlStyle}>
              {[
                { value: "trash", label: t("settings.deleteMode.trash") },
                { value: "systemTrash", label: t("settings.deleteMode.systemTrash") },
                { value: "permanent", label: t("settings.deleteMode.permanent") },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => handleDeleteModeChange(value)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background:
                      settings.deleteMode === value
                        ? "var(--link-color)"
                        : "var(--bg-primary)",
                    color:
                      settings.deleteMode === value ? "var(--link-color-contrast)" : "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {settings.deleteMode === "trash" && (
            <div style={{ ...rowStyle, borderBottom: "none" }}>
              <div>
                <span style={labelStyle}>{t("settings.trashRetention.label")}</span>
                <div style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                  {t("settings.trashRetention.hint")}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <NumberField
                  min={1}
                  fallback={30}
                  value={settings.trashRetentionDays ?? 30}
                  onCommit={handleTrashRetentionChange}
                  style={{
                    width: 64,
                    padding: "4px 8px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background: "var(--bg-primary)",
                    color: "var(--text-primary)",
                    fontSize: 14,
                    textAlign: "center",
                  }}
                />
                <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{t("common.days")}</span>
              </div>
            </div>
          )}
        </div>

        {MONETIZATION_ENABLED && (
          <div style={sectionStyle}>
            <h3 style={{ marginBottom: 12 }}>{t("settings.license.sectionTitle")}</h3>

            <div style={{ ...rowStyle, borderBottom: "none" }}>
              <span style={labelStyle}>{t("settings.license.status")}</span>
              <div style={{ ...controlStyle, flexDirection: "column", alignItems: "flex-end" }}>
                <span style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: licenseState === 'permanent' ? 'var(--link-color)' : 'var(--text-primary)',
                }}>
                  {getLicenseLabel()}
                </span>
                {canPurchase && (
                  <button
                    onClick={() => setPaywallOpen(true)}
                    style={{
                      marginTop: 8,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 16px",
                      borderRadius: 6,
                      border: "1px solid var(--border)",
                      background: "var(--primary)",
                      color: "var(--primary-foreground)",
                      cursor: "pointer",
                      fontSize: 14,
                      fontWeight: 500,
                    }}
                  >
                    <Crown size={16} />
                    {t("settings.license.purchase")}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Other Section */}
        <div style={sectionStyle}>
          <h3 style={{ marginBottom: 12 }}>{t("settings.sections.other")}</h3>

          <div style={rowStyle}>
            <span style={labelStyle}>{t("settings.version")}</span>
            <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>
              {version}
            </span>
          </div>

          <div style={rowStyle}>
            <span style={labelStyle}>{t("settings.help")}</span>
            <button
              onClick={() => setHelpModalOpen(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "6px 10px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: "var(--bg-primary)",
                color: "var(--text-primary)",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              <HelpCircle size={14} />
              {t("settings.documentation")}
            </button>
          </div>

          <div style={rowStyle}>
            <span style={labelStyle}>{t("settings.shortcuts")}</span>
            <button
              onClick={() => setShortcutsModalOpen(true)}
              data-tutorial-id="open-shortcuts"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "6px 10px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: "var(--bg-primary)",
                color: "var(--text-primary)",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              <Keyboard size={14} />
              {t("settings.configure")}
            </button>
          </div>

          <div style={{ ...rowStyle, borderBottom: "none" }}>
            <span style={labelStyle}>{t("settings.language.label")}</span>
            <div style={{ position: "relative" }}>
              <button
                onClick={() => setLangDropdownOpen(!langDropdownOpen)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 10px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--bg-primary)",
                  color: "var(--text-primary)",
                  cursor: "pointer",
                  fontSize: 13,
                  minWidth: 100,
                  justifyContent: "space-between",
                }}
              >
                {languages.find((l) => l.value === settings.language)?.label ||
                  t("settings.language.system")}
                <ChevronDown size={12} />
              </button>
              {langDropdownOpen && (
                <div
                  style={{
                    position: "absolute",
                    top: "100%",
                    right: 0,
                    marginTop: 4,
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    background: "var(--bg-primary)",
                    overflow: "hidden",
                    zIndex: 10,
                  }}
                >
                  {languages.map((lang) => (
                    <button
                      key={lang.value}
                      onClick={() => handleLanguageChange(lang.value)}
                      style={{
                        display: "block",
                        width: "100%",
                        padding: "6px 12px",
                        border: "none",
                        background:
                          settings.language === lang.value
                            ? "var(--link-color)"
                            : "transparent",
                        color:
                          settings.language === lang.value
                            ? "var(--link-color-contrast)"
                            : "var(--text-primary)",
                        cursor: "pointer",
                        fontSize: 13,
                        textAlign: "left",
                      }}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <ShortcutsModal
          open={shortcutsModalOpen}
          onOpenChange={setShortcutsModalOpen}
        />
        <HelpModal
          open={helpModalOpen}
          onOpenChange={setHelpModalOpen}
        />

        {MONETIZATION_ENABLED && paywallOpen && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setPaywallOpen(false);
            }}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "20px",
            }}
          >
            <Paywall onClose={() => setPaywallOpen(false)} compact />
          </div>
        )}

        {/* Permanent delete warning */}
        {pendingPermanent && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingPermanent(false);
            }}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "20px",
            }}
          >
            <div
              style={{
                background: "var(--bg-primary)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 24,
                maxWidth: 420,
              }}
            >
              <div style={{ fontSize: 15, lineHeight: 1.6, marginBottom: 20, color: "var(--text-primary)" }}>
                {t("settings.deleteMode.permanentWarning")}
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
                <button
                  onClick={() => setPendingPermanent(false)}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    background: "var(--bg-primary)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    fontSize: 14,
                  }}
                >
                  {t("common.cancel")}
                </button>
                <button
                  onClick={confirmPermanent}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "none",
                    background: "#dc2626",
                    color: "white",
                    cursor: "pointer",
                    fontSize: 14,
                    fontWeight: 500,
                  }}
                >
                  {t("common.confirm")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Settings;
