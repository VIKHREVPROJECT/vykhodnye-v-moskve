import type { Category, District } from './types'

export const CATEGORIES: Category[] = [
  {
    slug: 'museum',
    label: 'Музеи',
    emoji: '🏛️',
    filter: '["tourism"="museum"]',
    photo: '/cat-museum.jpg',
    fact: 'Оружейная палата Кремля — первый общедоступный музей Москвы, основан в 1806 году.',
  },
  {
    slug: 'gallery',
    label: 'Галереи и выставки',
    emoji: '🖼️',
    filter: '["tourism"="gallery"]',
    photo: '/cat-gallery.jpg',
    fact: 'Третьяковская галерея основана в 1856 году — одно из крупнейших собраний русского искусства.',
  },
  {
    slug: 'theatre',
    label: 'Театры',
    emoji: '🎭',
    filter: '["amenity"="theatre"]',
    photo: '/cat-theatre.jpg',
    fact: 'Большой театр ведёт историю с 1776 года — один из старейших театров России.',
  },
  {
    slug: 'cinema',
    label: 'Кинотеатры',
    emoji: '🎬',
    filter: '["amenity"="cinema"]',
    photo: '/cat-cinema.jpg',
    fact: 'Фильм «Москва слезам не верит» получил «Оскар» в 1981 году — визитная карточка Москвы на экране.',
  },
  {
    slug: 'active',
    label: 'Активный отдых',
    emoji: '🏎️',
    filter: '["leisure"="sports_centre"]',
    photo: '/cat-active.jpg',
    fact: 'Георгий Чивчян — двукратный чемпион мира по дрифту (FIA Intercontinental Drifting Cup, 2018–2019).',
  },
]

// bbox = [юг, запад, север, восток] — приблизительные границы округов.
export const DISTRICTS: District[] = [
  { slug: 'all', label: 'Вся Москва', bbox: [55.15, 36.9, 56.05, 37.95] },
  { slug: 'cao', label: 'Центральный округ (ЦАО)', bbox: [55.7, 37.5, 55.8, 37.7] },
  { slug: 'sao', label: 'Северный округ (САО)', bbox: [55.76, 37.35, 55.9, 37.6] },
  { slug: 'svao', label: 'Северо-Восточный (СВАО)', bbox: [55.78, 37.5, 55.93, 37.8] },
  { slug: 'vao', label: 'Восточный (ВАО)', bbox: [55.7, 37.65, 55.85, 37.95] },
  { slug: 'yuvao', label: 'Юго-Восточный (ЮВАО)', bbox: [55.6, 37.6, 55.72, 37.85] },
  { slug: 'yuao', label: 'Южный (ЮАО)', bbox: [55.55, 37.5, 55.68, 37.7] },
  { slug: 'yuzao', label: 'Юго-Западный (ЮЗАО)', bbox: [55.55, 37.35, 55.7, 37.6] },
  { slug: 'zao', label: 'Западный (ЗАО)', bbox: [55.62, 37.25, 55.78, 37.45] },
  { slug: 'szao', label: 'Северо-Западный (СЗАО)', bbox: [55.76, 37.3, 55.88, 37.5] },
  { slug: 'zelao', label: 'Зеленоградский (ЗелАО)', bbox: [55.95, 37.1, 56.05, 37.3] },
  { slug: 'nao', label: 'Новомосковский (НАО)', bbox: [55.45, 37.1, 55.6, 37.6] },
  { slug: 'tinao', label: 'Троицкий (ТиНАО)', bbox: [55.15, 36.9, 55.55, 37.35] },
]
