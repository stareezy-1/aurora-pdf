import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router";
import { NavBar } from "@/components/NavBar/NavBar";
import { Footer } from "@/components/Footer/Footer";
import { usePageTitle } from "@/hooks/usePageTitle";
import { TOOL_REGISTRY, getToolsByCategory } from "@/lib/tool-registry";

// ── Category filter tabs ───────────────────────────────────────────────────

type FilterTab =
  | "All"
  | "Convert"
  | "Edit"
  | "Organize"
  | "Optimize"
  | "Secure";

const FILTER_TABS: FilterTab[] = [
  "All",
  "Convert",
  "Edit",
  "Organize",
  "Optimize",
  "Secure",
];

const CATEGORY_MAP: Record<FilterTab, string[]> = {
  All: [],
  Convert: ["convert-to", "convert-from"],
  Edit: ["edit"],
  Organize: ["organize"],
  Optimize: ["optimize"],
  Secure: ["secure"],
};

// ── Animated counter ───────────────────────────────────────────────────────

function AnimatedCounter({
  target,
  suffix = "",
}: {
  target: number;
  suffix?: string;
}) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let start = 0;
    const step = Math.ceil(target / 40);
    const timer = setInterval(() => {
      start += step;
      if (start >= target) {
        setCount(target);
        clearInterval(timer);
      } else setCount(start);
    }, 30);
    return () => clearInterval(timer);
  }, [target]);
  return (
    <>
      {count.toLocaleString()}
      {suffix}
    </>
  );
}

// ── Hero visual: a privacy manifest panel (honest, not a fake PDF preview) ──

function PrivacyManifest() {
  const rows = [
    { k: "upload", v: "none", ok: true },
    { k: "server", v: "never", ok: true },
    { k: "account", v: "not required", ok: true },
    { k: "runtime", v: "your browser", ok: true },
    { k: "cost", v: "free, open source", ok: true },
  ];
  return (
    <div className="hero-manifest" aria-hidden="true">
      <div className="hero-manifest-head">
        <span className="hero-manifest-dot" />
        <span className="hero-manifest-title">processing.log</span>
      </div>
      <div className="hero-manifest-body">
        {rows.map((r) => (
          <div key={r.k} className="hero-manifest-row">
            <span className="hero-manifest-key">{r.k}</span>
            <span className="hero-manifest-line" />
            <span className="hero-manifest-val">{r.v}</span>
            <span className="hero-manifest-check">✓</span>
          </div>
        ))}
        <div className="hero-manifest-foot">
          <span className="hero-manifest-foot-icon">🛡</span>
          <span>All work stays on this device.</span>
        </div>
      </div>
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────

const TOOL_COUNT = TOOL_REGISTRY.length;

export default function HomePage() {
  usePageTitle("Home");
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<FilterTab>("All");

  const visibleTools =
    activeTab === "All"
      ? TOOL_REGISTRY
      : TOOL_REGISTRY.filter((t) =>
          CATEGORY_MAP[activeTab].includes(t.category),
        );

  return (
    <div
      className="page-wrap"
      style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}
    >
      <style>{`
        @media (max-width: 600px) {
          .home-tool-grid { grid-template-columns: repeat(2, 1fr) !important; }
          .hero-asset { display: none !important; }
        }
        .filter-tab {
          padding: 7px 16px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: transparent;
          color: var(--text-2);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s;
          font-family: var(--font);
          white-space: nowrap;
        }
        .filter-tab:hover { border-color: var(--border-2); color: var(--text); }
        .filter-tab.active { background: var(--green); border-color: var(--green); color: var(--on-green); }
        .tool-card {
          display: flex;
          flex-direction: column;
          gap: 10px;
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: 18px;
          text-decoration: none;
          transition: border-color 0.15s, transform 0.15s, box-shadow 0.15s, background 0.15s;
        }
        .tool-card:hover {
          transform: translateY(-2px);
          background: var(--surface);
        }
        .feature-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: 24px;
          transition: border-color 0.2s, transform 0.2s;
        }
        .feature-card:hover { border-color: var(--border-2); transform: translateY(-2px); }

        /* Hero privacy manifest */
        .hero-manifest {
          width: 320px;
          max-width: 100%;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-lg);
          overflow: hidden;
          font-family: var(--font-mono);
        }
        .hero-manifest-head {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          background: var(--surface-2);
          border-bottom: 1px solid var(--border);
        }
        .hero-manifest-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: var(--green);
          box-shadow: 0 0 0 3px rgba(45,212,167,0.15);
        }
        .hero-manifest-title {
          font-size: 12px; color: var(--text-muted); letter-spacing: 0.02em;
        }
        .hero-manifest-body { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
        .hero-manifest-row {
          display: flex; align-items: center; gap: 8px; font-size: 12.5px;
        }
        .hero-manifest-key { color: var(--text-muted); flex-shrink: 0; }
        .hero-manifest-line { flex: 1; height: 1px; background: var(--border); }
        .hero-manifest-val { color: var(--text-2); flex-shrink: 0; }
        .hero-manifest-check { color: var(--green); flex-shrink: 0; }
        .hero-manifest-foot {
          display: flex; align-items: center; gap: 8px;
          margin-top: 4px; padding-top: 14px;
          border-top: 1px solid var(--border);
          font-size: 12px; color: var(--text-2);
        }
        .hero-manifest-foot-icon { font-size: 14px; }
      `}</style>

      <NavBar currentPath={location.pathname} />

      <main style={{ flex: 1 }}>
        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <section
          style={{
            position: "relative",
            overflow: "hidden",
            padding: "clamp(48px, 8vw, 96px) 20px clamp(56px, 8vw, 96px)",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: -200,
              left: "50%",
              transform: "translateX(-50%)",
              width: 800,
              height: 600,
              background:
                "radial-gradient(ellipse at center, rgba(45,212,167,0.06) 0%, rgba(167,139,250,0.04) 40%, transparent 70%)",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
              backgroundSize: "60px 60px",
              opacity: 0.3,
              pointerEvents: "none",
            }}
          />

          <div
            style={{
              maxWidth: 1100,
              margin: "0 auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 48,
              flexWrap: "wrap",
              position: "relative",
            }}
          >
            <div style={{ flex: "1 1 400px", maxWidth: 560 }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 14px",
                  borderRadius: 20,
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  fontSize: 12,
                  fontWeight: 600,
                  fontFamily: "var(--font-mono)",
                  color: "var(--text-2)",
                  marginBottom: 24,
                  letterSpacing: "0.04em",
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "var(--green)",
                    animation: "pulse 2s ease-in-out infinite",
                    display: "inline-block",
                  }}
                />
                free · open source · private
              </div>

              <h1
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "clamp(34px, 5.4vw, 62px)",
                  fontWeight: 600,
                  lineHeight: 1.02,
                  letterSpacing: "-0.04em",
                  marginBottom: 20,
                  color: "var(--text)",
                }}
              >
                PDF tools that never
                <br />
                see your <span style={{ color: "var(--green)" }}>files</span>.
              </h1>

              <p
                style={{
                  fontSize: "clamp(15px, 2vw, 18px)",
                  color: "var(--text-2)",
                  lineHeight: 1.7,
                  marginBottom: 32,
                  maxWidth: 480,
                }}
              >
                <strong style={{ color: "var(--text)" }}>
                  {TOOL_COUNT} PDF utilities
                </strong>{" "}
                to compress, convert, edit, sign, merge, split, and watermark.
                Every one runs{" "}
                <strong style={{ color: "var(--text)" }}>
                  entirely in your browser
                </strong>
                . Nothing is ever uploaded.
              </p>

              <div
                style={{
                  display: "flex",
                  gap: 12,
                  flexWrap: "wrap",
                  marginBottom: 40,
                }}
              >
                <Link to="/compress" className="btn btn-primary btn-lg">
                  Compress a PDF
                </Link>
                <a href="#tools" className="btn btn-secondary btn-lg">
                  Browse {TOOL_COUNT} tools ↓
                </a>
              </div>

              <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                {["No uploads, ever", "No account needed", "Works offline"].map(
                  (label) => (
                    <div
                      key={label}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 7,
                        fontSize: 13,
                        color: "var(--text-muted)",
                      }}
                    >
                      <span style={{ color: "var(--green)", fontWeight: 700 }}>
                        ✓
                      </span>
                      <span>{label}</span>
                    </div>
                  ),
                )}
              </div>
            </div>

            <div
              className="hero-asset"
              style={{
                flex: "0 0 auto",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <PrivacyManifest />
            </div>
          </div>
        </section>

        {/* ── Stats bar ─────────────────────────────────────────────────── */}
        <section
          style={{
            borderTop: "1px solid var(--border)",
            borderBottom: "1px solid var(--border)",
            background: "var(--surface)",
            padding: "24px 20px",
          }}
        >
          <div
            style={{
              maxWidth: 1100,
              margin: "0 auto",
              display: "flex",
              justifyContent: "center",
              gap: "clamp(24px, 6vw, 80px)",
              flexWrap: "wrap",
            }}
          >
            {[
              { value: TOOL_COUNT, suffix: "+", label: "PDF Tools" },
              { value: 100, suffix: "%", label: "Client-Side" },
              { value: 0, suffix: "", label: "Uploads" },
              { value: 0, suffix: "", label: "Accounts" },
            ].map(({ value, suffix, label }) => (
              <div key={label} style={{ textAlign: "center" }}>
                <div
                  style={{
                    fontSize: "clamp(24px, 4vw, 36px)",
                    fontWeight: 700,
                    color: "var(--green)",
                    lineHeight: 1,
                  }}
                >
                  <AnimatedCounter target={value} suffix={suffix} />
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginTop: 4,
                    fontWeight: 500,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                  }}
                >
                  {label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── How it works ──────────────────────────────────────────────── */}
        <section
          style={{
            padding: "clamp(48px, 6vw, 80px) 20px",
            background: "var(--bg)",
          }}
        >
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: 48 }}>
              <h2
                style={{
                  fontSize: "clamp(22px, 3vw, 32px)",
                  fontWeight: 700,
                  color: "var(--text)",
                  marginBottom: 8,
                }}
              >
                How it works
              </h2>
              <p
                style={{
                  fontSize: 14,
                  color: "var(--text-muted)",
                  maxWidth: 400,
                  margin: "0 auto",
                }}
              >
                Three steps. No server. No waiting.
              </p>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 24,
              }}
            >
              {[
                {
                  step: "01",
                  icon: "📂",
                  title: "Drop your file",
                  desc: "Drag & drop or click to select. Supports PDF, Word, Excel, images and more.",
                },
                {
                  step: "02",
                  icon: "⚡",
                  title: "Process locally",
                  desc: "Your browser handles everything using WebAssembly. Zero network requests.",
                },
                {
                  step: "03",
                  icon: "⬇",
                  title: "Download instantly",
                  desc: "Get your file immediately. All temporary data is wiped from memory.",
                },
              ].map(({ step, icon, title, desc }) => (
                <div
                  key={step}
                  className="feature-card"
                  style={{ position: "relative", overflow: "hidden" }}
                >
                  <div
                    style={{
                      position: "absolute",
                      top: 16,
                      right: 16,
                      fontSize: 48,
                      fontWeight: 700,
                      color: "var(--border)",
                      lineHeight: 1,
                      userSelect: "none",
                    }}
                  >
                    {step}
                  </div>
                  <div style={{ fontSize: 32, marginBottom: 14 }}>{icon}</div>
                  <h3
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: "var(--text)",
                      marginBottom: 8,
                    }}
                  >
                    {title}
                  </h3>
                  <p
                    style={{
                      fontSize: 13,
                      color: "var(--text-muted)",
                      lineHeight: 1.6,
                    }}
                  >
                    {desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Tool grid ─────────────────────────────────────────────────── */}
        <section
          id="tools"
          style={{
            padding: "clamp(48px, 6vw, 80px) 20px",
            background: "var(--surface)",
          }}
        >
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: 40 }}>
              <h2
                style={{
                  fontSize: "clamp(22px, 3vw, 32px)",
                  fontWeight: 700,
                  color: "var(--text)",
                  marginBottom: 8,
                }}
              >
                {TOOL_COUNT}+ tools. One place.
              </h2>
              <p
                style={{
                  fontSize: 14,
                  color: "var(--text-muted)",
                  maxWidth: 480,
                  margin: "0 auto",
                }}
              >
                Everything you need to work with PDFs. Free, private, instant.
                No uploads, no accounts.
              </p>
            </div>

            {/* Filter tabs */}
            <div
              style={{
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                justifyContent: "center",
                marginBottom: 32,
              }}
            >
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab}
                  className={`filter-tab${activeTab === tab ? " active" : ""}`}
                  onClick={() => setActiveTab(tab)}
                  aria-pressed={activeTab === tab}
                >
                  {tab}
                  {tab !== "All" && (
                    <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.7 }}>
                      (
                      {tab === "Convert"
                        ? TOOL_REGISTRY.filter((t) =>
                            ["convert-to", "convert-from"].includes(t.category),
                          ).length
                        : getToolsByCategory(tab.toLowerCase() as any).length}
                      )
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div
              className="home-tool-grid"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
                gap: 12,
              }}
              role="list"
              aria-label="Available PDF tools"
            >
              {visibleTools.map(
                ({ path, name, icon, color, bg, description }) => (
                  <Link
                    key={path}
                    to={path}
                    role="listitem"
                    aria-label={name}
                    className="tool-card"
                    style={{ "--tool-color": color } as React.CSSProperties}
                    onMouseEnter={(e) => {
                      const el = e.currentTarget as HTMLElement;
                      el.style.borderColor = color;
                      el.style.boxShadow = `0 8px 24px ${color}22`;
                    }}
                    onMouseLeave={(e) => {
                      const el = e.currentTarget as HTMLElement;
                      el.style.borderColor = "var(--border)";
                      el.style.boxShadow = "none";
                    }}
                  >
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: "var(--radius-md)",
                        background: bg,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 20,
                      }}
                    >
                      {icon}
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: "var(--text)",
                          marginBottom: 3,
                        }}
                      >
                        {name}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--text-muted)",
                          lineHeight: 1.5,
                        }}
                      >
                        {description}
                      </div>
                    </div>
                    <div
                      style={{
                        marginTop: "auto",
                        fontSize: 11,
                        color,
                        fontWeight: 600,
                      }}
                    >
                      Open →
                    </div>
                  </Link>
                ),
              )}
            </div>
          </div>
        </section>

        {/* ── Feature highlights ────────────────────────────────────────── */}
        <section
          style={{
            padding: "clamp(48px, 6vw, 80px) 20px",
            background: "var(--bg)",
          }}
        >
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: 48 }}>
              <h2
                style={{
                  fontSize: "clamp(22px, 3vw, 32px)",
                  fontWeight: 700,
                  color: "var(--text)",
                  marginBottom: 8,
                }}
              >
                Why AuroraPDF?
              </h2>
              <p
                style={{
                  fontSize: 14,
                  color: "var(--text-muted)",
                  maxWidth: 400,
                  margin: "0 auto",
                }}
              >
                Built different from every other PDF tool out there.
              </p>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: 20,
              }}
            >
              {[
                {
                  icon: "🛡",
                  color: "#2dd4a7",
                  title: "Zero server uploads",
                  desc: "Your files never leave your device. All processing happens in your browser using WebAssembly and pdf-lib.",
                },
                {
                  icon: "⚡",
                  color: "#f59e0b",
                  title: "Instant results",
                  desc: "No queues, no waiting for server processing. Everything runs at native speed directly in your browser.",
                },
                {
                  icon: "🔓",
                  color: "#00ccff",
                  title: "No account required",
                  desc: "Open a tool, use it, download your file. No sign-up, no email, no subscription, ever.",
                },
                {
                  icon: "📱",
                  color: "#a78bfa",
                  title: "Works offline",
                  desc: "Install as a PWA and use all tools without an internet connection. Your data stays on your device.",
                },
                {
                  icon: "🔒",
                  color: "#ef4444",
                  title: "Open source",
                  desc: "Full source code on GitHub. Audit it, fork it, contribute to it. No black boxes.",
                },
                {
                  icon: "🌍",
                  color: "#4ade80",
                  title: "Free forever",
                  desc: "No freemium tricks, no file size limits, no watermarks. Every tool is completely free.",
                },
              ].map(({ icon, color, title, desc }) => (
                <div key={title} className="feature-card">
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "var(--radius-md)",
                      background: `${color}18`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 22,
                      marginBottom: 14,
                    }}
                  >
                    {icon}
                  </div>
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: "var(--text)",
                      marginBottom: 8,
                    }}
                  >
                    {title}
                  </h3>
                  <p
                    style={{
                      fontSize: 13,
                      color: "var(--text-muted)",
                      lineHeight: 1.6,
                    }}
                  >
                    {desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Privacy CTA ───────────────────────────────────────────────── */}
        <section
          style={{
            padding: "clamp(48px, 6vw, 80px) 20px",
            background: "var(--surface)",
          }}
        >
          <div
            style={{
              maxWidth: 900,
              margin: "0 auto",
              background:
                "linear-gradient(135deg, rgba(45,212,167,0.05) 0%, rgba(167,139,250,0.05) 100%)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-xl)",
              padding: "clamp(32px, 5vw, 56px)",
              textAlign: "center",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: -80,
                left: "50%",
                transform: "translateX(-50%)",
                width: 400,
                height: 300,
                background:
                  "radial-gradient(ellipse, rgba(45,212,167,0.07) 0%, transparent 70%)",
                pointerEvents: "none",
              }}
            />
            <div style={{ fontSize: 48, marginBottom: 16 }}>🛡</div>
            <h2
              style={{
                fontSize: "clamp(22px, 3vw, 32px)",
                fontWeight: 700,
                color: "var(--text)",
                marginBottom: 12,
              }}
            >
              Your privacy is the whole point.
            </h2>
            <p
              style={{
                fontSize: 15,
                color: "var(--text-2)",
                lineHeight: 1.7,
                maxWidth: 560,
                margin: "0 auto 32px",
              }}
            >
              Most PDF tools quietly upload your files to their servers.
              AuroraPDF runs every operation in your browser with WebAssembly,
              so the files stay with you. There is no server that could see
              them.
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              {[
                { icon: "🚫", text: "No server uploads" },
                { icon: "🔒", text: "No data storage" },
                { icon: "👤", text: "No accounts" },
                { icon: "📊", text: "No file analytics" },
              ].map(({ icon, text }) => (
                <div
                  key={text}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 16px",
                    borderRadius: 20,
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    fontSize: 13,
                    color: "var(--text-2)",
                    fontWeight: 600,
                  }}
                >
                  <span>{icon}</span> {text}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
