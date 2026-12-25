export function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?!-)){0,38}$/.test(username)
    && !username.endsWith('-')
}
