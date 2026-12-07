export const siteConfig = {
  name: 'Тамагочі Світ',
  shortName: 'Тамагочі',
  description:
    'Соціальна мережа, де ти створюєш власного тамагочі — вигадану істоту з расою, видом і характером — і доглядаєш за ним разом з друзями.',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  locale: 'uk_UA',
}
