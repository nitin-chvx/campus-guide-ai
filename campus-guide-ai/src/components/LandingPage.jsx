import campusHero from "../assets/Golden Hour University Campus Panorama.png";
import "./LandingPage.css";

const campusOptions = [
  {
    id: "mangalayatan",
    name: "Mangalayatan University",
    description: "Explore buildings, rooms and campus services.",
  },
];

const collageScenes = [
  { key: "buildings", label: "Campus buildings", source: "USER-PROVIDED PHOTO" },
  { key: "classrooms", label: "Classrooms", source: "ILLUSTRATION" },
  { key: "library", label: "Library", source: "ILLUSTRATION" },
  { key: "laboratories", label: "Laboratories", source: "ILLUSTRATION" },
  { key: "campus-life", label: "Campus life", source: "ILLUSTRATION" },
];

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path d="M4.75 12h14.5m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LandingPage({ isEntering, onEnterCampus }) {
  const scrollToCampusOptions = () => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("campus-options")?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
  };

  return (
    <main
      className={`landing-page${isEntering ? " is-entering" : ""}`}
      style={{ "--landing-campus-image": `url("${campusHero}")` }}
    >
      <div className="landing-backdrop" aria-hidden="true" />
      <div className="landing-grain" aria-hidden="true" />

      <header className="landing-header">
        <a className="landing-brand" href="#welcome" aria-label="Campus Guide AI">
          <span className="landing-brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="landing-brand-name">Campus Guide <b>AI</b></span>
        </a>

        <button className="landing-header-action" type="button" onClick={scrollToCampusOptions}>
          Explore campuses
          <ArrowIcon />
        </button>
      </header>

      <section id="welcome" className="landing-content" aria-label="Welcome to Campus Guide AI">
        <div className="landing-copy">
          <span className="landing-eyebrow">
            <span className="landing-eyebrow-dot" />
            ONE GUIDE. EVERY CAMPUS.
          </span>

          <h1 className="landing-title">
            <span>CAMPUS</span>
            <span className="landing-title-second">GUIDE <i>AI</i></span>
          </h1>

          <p className="landing-tagline">Your campus. Your world. One intelligent guide.</p>
          <div className="landing-title-rule" aria-hidden="true"><span /></div>
        </div>

        <div className="landing-choice-wrap" id="campus-options">
          <div className="landing-orbit landing-orbit-one" aria-hidden="true" />
          <div className="landing-orbit landing-orbit-two" aria-hidden="true" />

          <section className="landing-college-panel" aria-labelledby="landing-campus-heading">
            <div className="landing-panel-topline">
              <span>AVAILABLE CAMPUSES</span>
              <span className="landing-panel-index">
                {String(campusOptions.length).padStart(2, "0")} {campusOptions.length === 1 ? "CAMPUS" : "CAMPUSES"}
              </span>
            </div>

            <h2 className="landing-campus-heading" id="landing-campus-heading">Choose your campus</h2>

            <div className="landing-collage" aria-label="Campus imagery and illustrative scenes">
              {collageScenes.map((scene, index) => (
                <div
                  className={`landing-collage-tile landing-collage-${scene.key}`}
                  key={scene.key}
                  style={scene.key === "buildings" ? { "--collage-image": `url("${campusHero}")` } : undefined}
                  aria-label={`${scene.label}: ${scene.source.toLowerCase()}`}
                >
                  {scene.key !== "buildings" && (
                    <span className={`landing-scene-art landing-scene-${scene.key}`} aria-hidden="true">
                      <i /><i /><i /><i />
                    </span>
                  )}
                  <span className="landing-tile-number">0{index + 1}</span>
                  <span className="landing-tile-meta">{scene.source}</span>
                  <span className="landing-tile-label">{scene.label}</span>
                </div>
              ))}
            </div>

            <p className="landing-collage-caption">
              One campus photo and four illustrations. Illustrations are not photos of university facilities.
            </p>

            <div className="landing-campus-options" aria-label="Campus options">
              {campusOptions.map((campus) => (
                <button
                  className="landing-campus-option"
                  key={campus.id}
                  type="button"
                  onClick={() => onEnterCampus(campus.id)}
                  aria-label={`Choose ${campus.name} and open its campus guide`}
                  disabled={isEntering}
                >
                  <span className="landing-campus-option-mark" aria-hidden="true">M</span>
                  <span className="landing-college-copy">
                    <span className="landing-college-kicker">CAMPUS GUIDE AVAILABLE</span>
                    <span className="landing-college-name">{campus.name}</span>
                    <span className="landing-college-description">{campus.description}</span>
                  </span>
                  <span className="landing-select-button" aria-hidden="true">
                    <ArrowIcon />
                  </span>
                </button>
              ))}
            </div>
          </section>

          <span className="landing-side-note landing-side-note-left" aria-hidden="true">DISCOVER · NAVIGATE · BELONG</span>
          <span className="landing-side-note landing-side-note-right" aria-hidden="true">CAMPUS GUIDE AI</span>
        </div>
      </section>

      <footer className="landing-footer">
        <span>AN INTELLIGENT CAMPUS COMPANION</span>
        <span className="landing-footer-line" aria-hidden="true" />
        <span>BUILT FOR YOUR CAMPUS</span>
      </footer>

      {isEntering && (
        <div className="landing-transition" role="status" aria-live="polite">
          <span className="landing-transition-mark" aria-hidden="true">C</span>
          <p>CAMPUS GUIDE AI</p>
          <h2>Welcome to Mangalayatan University</h2>
          <span className="landing-transition-caption">Opening your campus guide</span>
        </div>
      )}
    </main>
  );
}

export default LandingPage;
