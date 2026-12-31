import './residence.css'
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
// Coordinates in the original 16:9 tour renders, measured from the centre.
const pins: Record<string, number[][]> = {
  living: [
    [13, -16, 10],
    [14, 19, -9],
    [15, 3, 11],
  ],
  bedroom: [
    [2, 9, 10],
    [4, 28, 11],
  ],
  kitchen: [
    [0, 1, -9],
    [20, 2, 11],
  ],
  night: [
    [2, 9, 10],
    [4, 28, 11],
  ],
}
const rooms = [
  ['', 'All'],
  ['living', 'Living room'],
  ['master', 'Bedroom'],
  ['guest', 'Guest room'],
  ['kitchen', 'Kitchen & dining'],
  ['bathroom', 'Bathroom'],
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
  const [room, setRoom] = useState('')
  const products = CATALOG_ITEMS.map((item, index) => ({ item, index })).filter(
    ({ item }) => !room || item.targetRoom === room,
  )
  return (
    <div className="residence">
      <header className="mast">
        <Wordmark />
        <nav>
          <a href="#tour">Home tour</a>
          <a href="#collection">Catalogue</a>
          <a href="#workflow">How it works</a>
        </nav>
        {!signedIn && <button onClick={login}>Sign in</button>}
        <button className="solid" onClick={join}>
          {signedIn ? 'Workspace' : 'Get started'} ↗︎
        </button>
      </header>
      <section id="tour" aria-label="Sample home">
        <div className={'scene scene-' + key}>
          <img
            src={'/tours/' + key + '-sm.webp'}
            srcSet={
              '/tours/' + key + '-sm.webp 1360w, /tours/' + key + '.webp 3840w'
            }
            sizes="100vw"
            alt={title + ' rendered in the 3D studio'}
          />
          {pins[key]?.map(([i, x, y]) => (
            <button
              key={i}
              className="pin"
              aria-label={'Customise ' + CATALOG_ITEMS[i].name}
              style={{
                left:
                  'clamp(24px, 50% + ' +
                  x +
                  ' * max(1cqw, 1.77778cqh), 100% - 24px)',
                top: 'calc(50% + ' + y + ' * max(.5625cqw, 1cqh))',
              }}
              onClick={() => enter(i)}
            >
              +<span>{CATALOG_ITEMS[i].name}</span>
            </button>
          ))}
          <a
            className="uhd"
            href={'/tours/' + key + '.webp'}
            target="_blank"
            rel="noreferrer"
          >
            Open 4K ↗︎
          </a>
          <div className="room-label">
            <small>
              Sample residence &nbsp; / &nbsp; 0{slide + 1} of 0{images.length}
            </small>
            <h1 aria-live="polite">{title}</h1>
            <button className="tour-go" onClick={() => enter()}>
              Enter 3D home <span>→</span>
            </button>
            <button className="import-plan" onClick={upload}>
              Import a plan ↗︎
            </button>
          </div>
          <div className="stepper">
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
              <img src={'/tours/' + id + '-sm.webp'} alt="" />
              <span>
                <small>0{i + 1}</small>
                {label}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section id="collection" className="tour-stock">
        <div className="tour-stock-heading">
          <h2>Furniture catalogue</h2>
          <button className="solid" onClick={() => enter(-1)}>
            Browse all {CATALOG_ITEMS.length} pieces →
          </button>
        </div>
        <div className="room-filter">
          {rooms.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={room === id}
              onClick={() => setRoom(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <p aria-live="polite">
          {products.length} pieces · Estimated prices · Select a piece to
          customise it in 3D
        </p>
        <div className="tour-stock-grid">
          {products.map(({ item, index }) => (
            <button key={item.name} onClick={() => enter(index)}>
              <div style={modelCard(index)}>
                <span aria-hidden="true">+</span>
              </div>
              <strong>{item.name}</strong>{' '}
              <small>₹{item.price?.toLocaleString('en-IN')}</small>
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
