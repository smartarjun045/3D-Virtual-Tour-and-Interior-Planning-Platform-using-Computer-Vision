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
      Tour &amp; Vision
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
}: {
  enter: (product?: number) => void
  login: () => void
  join: () => void
  upload: () => void
  signedIn: boolean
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
          {signedIn ? 'Workspace' : 'Get started'} ↗︎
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
                import.meta.env.BASE_URL +
                'tours/' +
                key +
                '-sm.webp 1360w, ' +
                import.meta.env.BASE_URL +
                'tours/' +
                key +
                '.webp 3840w'
              }
              sizes="100vw"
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
        <h2>From floor plan to furnished home.</h2>
        <div>
          {[
            [
              'Import your layout',
              'Upload a plan in metres, or use computer vision to interpret an image or PDF. Check the detected rooms before furnishing.',
            ],
            [
              'Design room by room',
              'Rotate a piece, check its dimensions and choose a finish. Use the 2D plan to adjust its location.',
            ],
            [
              'Walk and capture',
              'Explore the furnished space. Switch on the evening lights and save a 4K view of your design.',
            ],
          ].map(([heading, copy], i) => (
            <article key={i}>
              <small>0{i + 1}</small>
              <h3>{heading}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
        <button className="solid" onClick={join}>
          {signedIn ? 'Workspace' : 'Create your workspace'} ↗︎
        </button>
      </section>

      <footer>
        <Wordmark />
        <span>
          3D Virtual Tour and Interior Planning Platform using Computer Vision
        </span>
      </footer>
    </div>
  )
}
