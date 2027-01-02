const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatPrice(priceCents: number) {
  return currency.format(priceCents / 100);
}

// Catálogo local usado enquanto os cardápios ainda são fictícios.
export const restaurants = [
  {
    id: '764aae53-aaf1-439b-a204-958d7f868151',
    name: 'Forno da Vila',
    deliveryFeeCents: 1500,
    description: 'Pizzas de fermentação lenta assadas no forno a lenha.',
    sections: [
      {
        title: 'Pizzas',
        products: [
          {
            id: 'marguerita',
            name: 'Marguerita',
            description: 'Molho de tomate, muçarela e manjericão fresco.',
            priceCents: 4200,
          },
          {
            id: 'calabresa',
            name: 'Calabresa com cebola',
            description: 'Calabresa fatiada, cebola roxa e orégano.',
            priceCents: 4500,
          },
        ],
      },
      {
        title: 'Porções',
        products: [
          {
            id: 'focaccia',
            name: 'Focaccia de alecrim',
            description: 'Massa alta e macia, com azeite e flor de sal.',
            priceCents: 1850,
          },
        ],
      },
      {
        title: 'Bebidas',
        products: [
          {
            id: 'limonada',
            name: 'Limonada com hortelã',
            description:
              'Limão espremido na hora com hortelã e gelo. Copo de 400 ml.',
            priceCents: 1100,
          },
        ],
      },
    ],
  },
  {
    id: '253c65d1-98b9-4e17-a7eb-6ddcd401762d',
    name: 'Chapa do Beco',
    deliveryFeeCents: 1500,
    description: 'Hambúrgueres na chapa com pão tostado e molho da casa.',
    sections: [
      {
        title: 'Hambúrgueres',
        products: [
          {
            id: 'classico',
            name: 'Clássico do Beco',
            description:
              'Carne na chapa, queijo prato e maionese no pão tostado.',
            priceCents: 2850,
          },
          {
            id: 'duplo',
            name: 'Duplo com bacon',
            description: 'Dois hambúrgueres, cheddar e bacon crocante.',
            priceCents: 3600,
          },
        ],
      },
      {
        title: 'Porções',
        products: [
          {
            id: 'batatas',
            name: 'Batatas rústicas',
            description:
              'Batatas com casca e páprica, servidas com molho da casa.',
            priceCents: 1600,
          },
        ],
      },
      {
        title: 'Bebidas',
        products: [
          {
            id: 'mate',
            name: 'Mate gelado',
            description:
              'Chá-mate da casa com uma rodela de limão. Copo de 350 ml.',
            priceCents: 850,
          },
        ],
      },
    ],
  },
];

export type Product =
  (typeof restaurants)[number]['sections'][number]['products'][number];

function normalizeSearch(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function filterMenuSections(
  sections: (typeof restaurants)[number]['sections'],
  category: string | null,
  search: string,
) {
  const matchingSections =
    category === null
      ? sections
      : sections.filter((section) => section.title === category);
  const query = normalizeSearch(search.trim());
  if (!query) return matchingSections;

  return matchingSections
    .map((section) => ({
      ...section,
      products: section.products.filter((product) =>
        normalizeSearch(`${product.name} ${product.description}`).includes(
          query,
        ),
      ),
    }))
    .filter((section) => section.products.length > 0);
}
