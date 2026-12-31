import { useState } from 'react'
import { modelCard, CATALOG_ITEMS } from './catalogue'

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
  analysis,
}: {
  enter: (product?: number) => void
  login: () => void
  join: () => void
  upload: () => void
  signedIn: boolean
  analysis: React.ReactNode
}) {
  const [slide, setSlide] = useState(0)
  const [key, title] = images[slide]
  return (
    <div className="showcase">
      <header className="show-head">
        <Wordmark />
        <nav>
          <a href="#tour">Home tour</a>
          <a href="#collection">Furniture</a>
          <a href="#workflow">How it works</a>
        </nav>
        <div>
          {!signedIn && <button onClick={login}>Sign in</button>}
          <button className="forest" onClick={join}>
            {signedIn ? 'Workspace' : 'Get started'} ↗︎
          </button>
        </div>
      </header>
      <section id="tour" className="cover">
        <div className="cover-copy">
          <span className="kicker">01 / Virtual interiors</span>
          <h1>
            Walk through
            <br />
            <em>your plan.</em>
          </h1>
          <p>
            Explore your rooms at eye level. Try furniture, change finishes and
            see how your home feels from daylight to dusk.
          </p>
          <div className="cover-actions">
            <button className="forest" onClick={() => enter()}>
              Enter 3D home <span>→</span>
            </button>
            <button onClick={upload}>Import a plan ↗︎</button>
          </div>
          <small>Explore the sample home without signing in.</small>
        </div>
        <div className="cover-frame">
          <img
            key={key}
            src={'/tours/' + key + '-sm.webp'}
            alt={title + ' rendered in the 3D studio'}
          />
          <a
            className="uhd"
            target="_blank"
            rel="noreferrer"
            href={'/tours/' + key + '.webp'}
          >
            Open 4K ↗︎
          </a>
          <div className="cover-nav">
            <div>
              <small>0{slide + 1} / 05</small>
              <b>{title}</b>
            </div>
            <button
              aria-label="Previous view"
              onClick={() => setSlide((slide + 4) % 5)}
            >
              ←
            </button>
            <button
              aria-label="Next view"
              onClick={() => setSlide((slide + 1) % 5)}
            >
              →
            </button>
          </div>
        </div>
      </section>
      <div className="filmstrip">
        {images.map(([id, label], i) => (
          <button
            key={id}
            aria-pressed={slide === i}
            onClick={() => setSlide(i)}
          >
            <img src={'/tours/' + id + '-sm.webp'} alt="" />
            {label}
          </button>
        ))}
      </div>
      <section id="collection" className="collection-intro">
        <span className="kicker">02 / Furniture catalogue</span>
        <div>
          <h2>Find your pieces.</h2>
          <button onClick={() => enter(-1)}>
            Browse all {CATALOG_ITEMS.length} pieces →
          </button>
        </div>
        <div className="furniture-picks">
          {[13, 2, 16, 4].map((i) => (
            <button key={i} onClick={() => enter(i)}>
              <div style={modelCard(i)} />
              <span>
                {CATALOG_ITEMS[i].name} <small>View in 3D ↗︎</small>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section id="workflow" className="workflow">
        <span className="kicker">03 / How it works</span>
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
        <button className="forest" onClick={join}>
          Create your workspace ↗︎
        </button>
      </section>
      <details className="analysis">
        <summary>Project evaluation · illustrative metrics</summary>
        {analysis}
      </details>
      <footer>
        <Wordmark />
        <span>
          3D Virtual Tour and Interior Planning Platform using Computer Vision
        </span>
      </footer>
    </div>
  )
}
