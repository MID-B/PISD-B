// Position IDs saved by registration; department does not determine the dashboard.
export function getLoginDestination(positionId: string | null | undefined): string | null {
  switch (positionId) {
    case '0ec333af-8737-413f-adab-841a3067e485': // Director
    case '4acac2d4-8441-4cd8-bcd3-cf3ce4ca0ee0': // General Director
      return '/dashboard';
    case '265c9357-105c-437c-a244-6897122f17c1': // Information Technology
      return '/smki/dashboard';
    default:
      return null;
  }
}
