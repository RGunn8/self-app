/** Expo Router may give a param once or many times; screens need one string. */
export function paramString(value: string | string[] | undefined): string | undefined {
  if (value == null || value === '') return undefined;
  const one = Array.isArray(value) ? value[0] : value;
  return typeof one === 'string' && one.length > 0 ? one : undefined;
}