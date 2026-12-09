import { useState } from 'react'

export default function PlaceGallery({
  photos,
  name,
}: {
  photos: string[]
  name: string
}) {
  const [index, setIndex] = useState(0)

  if (photos.length === 0) return null

  const current = photos[Math.min(index, photos.length - 1)]

  return (
    <div className="gallery">
      <img className="gallery-main" src={current} alt={name} loading="lazy" />
      {photos.length > 1 && (
        <div className="gallery-thumbs">
          {photos.map((photo, i) => (
            <button
              key={photo}
              type="button"
              className={`gallery-thumb${i === index ? ' active' : ''}`}
              onClick={() => setIndex(i)}
            >
              <img src={photo} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
