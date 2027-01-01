import './residence.css'
import { useEffect, useState } from 'react'

export function Wordmark() {
  return (
    <span className="wordmark">
      <svg
        width="37"
        height="39"
        viewBox="0 0 40 40"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 13 20 3l17 10v17l-17 8-17-8zM3 13l17 9 17-9M20 22v16M11 34V18l17-10M29 34V18L12 8" />
      </svg>
      3D Interior Planning Platform
    </span>
  )
}
const images = [
  ['living', 'Living room'],
  ['bedroom', 'Primary suite'],
  ['kitchen', 'Kitchen & dining'],
  ['night', 'Evening light'],
  ['plan', 'Whole home'],
]
export default function Showcase({
  enter,
  login,
  join,
  upload,
  signedIn,
  admin,
}: {
  enter: (product?: number) => void
  login: () => void
  join: () => void
  upload: () => void
  signedIn: boolean
  admin: boolean
  analysis: React.ReactNode
}) {
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    if (paused) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setSlide((i) => (i + 1) % images.length)
    }, 2500)
    return () => window.clearInterval(timer)
  }, [paused])
  const title = images[slide][1]
  return (
    <div className="residence">
      <header className="mast">
        <Wordmark />
        <nav>
          <a href="#tour">Home tour</a>
          <a href="#workflow">How it works</a>
        </nav>
        {!signedIn && <button onClick={login}>Sign in</button>}
        <button className="solid" onClick={join}>
          {admin ? 'Admin' : signedIn ? 'Workspace' : 'Get started'} ↗︎
        </button>
      </header>
      <section id="tour" aria-label="Sample home">
        <div className="scene">
          {images.map(([key, label], i) => (
            <img
              key={key}
              className={key === 'plan' ? 'plan-picture' : ''}
              src={import.meta.env.BASE_URL + 'tours/' + key + '-sm.webp'}
              srcSet={
                i === slide
                  ? import.meta.env.BASE_URL +
                    'tours/' +
                    key +
                    '-sm.webp 1360w, ' +
                    import.meta.env.BASE_URL +
                    'tours/' +
                    key +
                    '.webp 3840w'
                  : undefined
              }
              sizes="(min-width: 950px) 60vw, 100vw"
              loading={i === slide ? 'eager' : 'lazy'}
              fetchPriority={i === slide ? 'high' : 'auto'}
              aria-hidden={slide !== i}
              alt={label + ' rendered in the 3D studio'}
            />
          ))}
          <div className="room-label">
            <small>
              Sample residence &nbsp; / &nbsp; 0{slide + 1} of 0{images.length}
            </small>
            <h1 aria-live={paused ? 'polite' : 'off'}>{title}</h1>
            <button className="tour-go" onClick={() => enter()}>
              Enter 3D home <span>→</span>
            </button>
            <button className="import-plan" onClick={upload}>
              Import a plan ↗︎
            </button>
          </div>
          <div className="stepper">
            <button
              aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? '▶' : 'Ⅱ'}
            </button>
            {[-1, 1].map((step) => (
              <button
                key={step}
                aria-label={step < 0 ? 'Previous view' : 'Next view'}
                onClick={() =>
                  setSlide((slide + step + images.length) % images.length)
                }
              >
                {step < 0 ? '←' : '→'}
              </button>
            ))}
          </div>
        </div>
        <div className="room-reel">
          {images.map(([id, label], i) => (
            <button
              key={id}
              aria-pressed={slide === i}
              onClick={() => setSlide(i)}
            >
              <img
                src={import.meta.env.BASE_URL + 'tours/' + id + '-sm.webp'}
                alt=""
              />
              <span>
                <small>0{i + 1}</small>
                {label}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section id="workflow" className="guide">
        <div className="guide-intro">
          <div>
            <p className="guide-kicker">A studio for your whole home</p>
            <h2>Make the space yours before it becomes real.</h2>
          </div>
          <p className="guide-summary">
            Bring the plan, the furniture and the final look together in one
            connected design workspace.
          </p>
        </div>
        <div className="guide-layout">
          <div className="guide-steps">
            {[
              [
                'LAYOUT',
                'Start with your floor plan',
                'Import a drawing or build the room layout yourself. Fine-tune the spaces before you start furnishing.',
              ],
              [
                'FURNISH',
                'Make every room feel right',
                'Place furniture, adjust dimensions and explore finishes while keeping your 2D plan in sync.',
              ],
              [
                'EXPERIENCE',
                'Step inside your design',
                'Move through the finished home, refine the atmosphere and save an image or a full-home video tour.',
              ],
            ].map(([stage, heading, copy], i) => (
              <article className="guide-step" key={stage}>
                <span className="guide-step-number">0{i + 1}</span>
                <div>
                  <small>{stage}</small>
                  <h3>{heading}</h3>
                  <p>{copy}</p>
                </div>
              </article>
            ))}
          </div>
          <div
            className="planner-demo"
            role="group"
            aria-label="Interior planning workspace preview"
          >
            <div className="planner-demo-bar">
              <span className="planner-window-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="planner-project">CEDAR HOUSE <i>/</i> LIVING + DINING</span>
              <span className="planner-save"><i /> Saved</span>
            </div>
            <div className="planner-demo-tools" aria-hidden="true">
              <span className="planner-tool-active">2D Plan</span>
              <span>3D View</span>
              <span>Materials</span>
              <span className="planner-scale">148 m² <i>⌄</i></span>
            </div>
            <div className="planner-demo-body">
              <div className="planner-plan">
                <div className="planner-panel-label">
                  <span>FLOOR PLAN</span>
                  <span>1:100</span>
                </div>
                <svg
                  className="planner-floorplan"
                  viewBox="0 0 320 260"
                  role="img"
                  aria-label="Two-dimensional furnished home floor plan"
                >
                  <rect
                    x="30"
                    y="22"
                    width="260"
                    height="216"
                    fill="#f8f6f0"
                    stroke="#34413b"
                    strokeWidth="7"
                  />
                  <path
                    d="M145 22v105H30m115 0h145M145 127v111m78-111v67h67"
                    fill="none"
                    stroke="#34413b"
                    strokeWidth="6"
                  />
                  <path
                    d="M54 50h68v52H54zm118 0h91v55h-91z"
                    fill="#e4ddd0"
                    stroke="#c6bcaa"
                    strokeWidth="2"
                  />
                  <path
                    d="M52 157h74v31H52zm11 34h52v19H63z"
                    fill="#c9d6c9"
                    stroke="#829686"
                    strokeWidth="2"
                  />
                  <rect
                    x="171"
                    y="150"
                    width="35"
                    height="62"
                    rx="3"
                    fill="#d9c7b5"
                    stroke="#a78b72"
                    strokeWidth="2"
                  />
                  <circle cx="238" cy="177" r="13" fill="#d7dfd1" />
                  <circle cx="238" cy="207" r="9" fill="#d7dfd1" />
                  <path
                    d="M135 115v24m-12-12h24M280 115v24m-12-12h24"
                    stroke="#d45a31"
                    strokeWidth="3"
                  />
                  <text x="66" y="118">ENTRY</text>
                  <text x="52" y="231">LIVING</text>
                  <text x="184" y="121">KITCHEN</text>
                  <text x="180" y="232">DINING</text>
                </svg>
                <div className="planner-plan-foot">
                  <span><i /> Walls aligned</span>
                  <span>3 rooms</span>
                </div>
              </div>
              <div className="planner-render">
                <img
                  src={import.meta.env.BASE_URL + 'tours/living-sm.webp'}
                  alt="Furnished living room in the 3D design preview"
                />
                <span className="planner-render-chip">LIVE 3D PREVIEW</span>
                <span className="planner-render-caption">
                  <small>LIVING ROOM</small>
                  Warm oak · soft natural light
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="guide-bottom">
          <p>
            <strong>One connected workspace.</strong> Your plan, furniture and
            3D view stay in sync as the design takes shape.
          </p>
          <button className="guide-cta" onClick={join}>
            {admin ? 'Open admin workspace' : signedIn ? 'Open your workspace' : 'Start planning'} <span>↗</span>
          </button>
        </div>
      </section>

      <footer className="residence-footer">
        <Wordmark />
        <span>Plan with precision. See it in 3D.</span>
        <nav aria-label="Footer">
          <a href="#tour">Explore the home</a>
          <a href="#workflow">How it works</a>
        </nav>
      </footer>
    </div>
  )
}
