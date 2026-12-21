const HARDWARE_TOPIC_PATH = /^\/hardware\/(?:nvidia|intel|amd|apple)(?:\/|$)/;

export function shouldHideSiteChrome(pathname: string | null): boolean {
  return pathname ? HARDWARE_TOPIC_PATH.test(pathname) : false;
}
