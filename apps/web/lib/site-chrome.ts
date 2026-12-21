export function shouldHideSiteChrome(pathname: string | null): boolean {
  return pathname ? pathname.startsWith("/hardware/") : false;
}
