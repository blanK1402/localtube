import type { MessageKey } from '../i18n'

/** Translation key of each category name, as YouTube returns it in Spanish (`hl=es`). */
const CATEGORY_KEYS: Record<string, MessageKey> = {
  'Automóviles y vehículos': 'category.autos',
  'Ciencia y tecnología': 'category.scienceTech',
  'Cine y animación': 'category.filmAnimation',
  Comedia: 'category.comedy',
  'Consejos y estilo': 'category.howTo',
  Deportes: 'category.sports',
  Educación: 'category.education',
  Entretenimiento: 'category.entertainment',
  Formación: 'category.education',
  'Gente y blogs': 'category.peopleBlogs',
  Juegos: 'category.gaming',
  Música: 'category.music',
  'Mascotas y animales': 'category.petsAnimals',
  'Noticias y política': 'category.news',
  'Películas y animación': 'category.filmAnimation',
  'Sin fines de lucro y activismo': 'category.nonprofits',
  Videojuegos: 'category.gaming',
  'Viajes y eventos': 'category.travel',
}

/** Label of a category name in the language of the interface. */
export function categoryLabel(name: string, t: (key: MessageKey) => string): string {
  const key = CATEGORY_KEYS[name]
  return key ? t(key) : name
}
