import Cookies from 'js-cookie';

const ACCESS_TOKEN_COOKIE = 'access_token';
const REFRESH_TOKEN_COOKIE = 'refresh_token';
const REMEMBER_LOGIN_COOKIE = 'remember_login';

const ACCESS_EXPIRES_DAYS = 30;
const REFRESH_EXPIRES_DAYS = 60;
const REMEMBER_PREF_EXPIRES_DAYS = 365;

const SECURE_FLAG = typeof window !== 'undefined' && window.location.protocol === 'https:';

const defaultOptions: Cookies.CookieAttributes = {
  sameSite: 'strict',
  secure: SECURE_FLAG,
};

export function getRememberLoginPreference(): boolean {
  return Cookies.get(REMEMBER_LOGIN_COOKIE) === '1';
}

export function setAuthTokens(access: string, refresh: string, rememberLogin: boolean): void {
  const options: Cookies.CookieAttributes = { ...defaultOptions };
  if (rememberLogin) {
    options.expires = ACCESS_EXPIRES_DAYS;
  }
  Cookies.set(ACCESS_TOKEN_COOKIE, access, options);

  const refreshOptions: Cookies.CookieAttributes = { ...defaultOptions };
  if (rememberLogin) {
    refreshOptions.expires = REFRESH_EXPIRES_DAYS;
  }
  Cookies.set(REFRESH_TOKEN_COOKIE, refresh, refreshOptions);
  Cookies.set(REMEMBER_LOGIN_COOKIE, rememberLogin ? '1' : '0', { ...defaultOptions, expires: REMEMBER_PREF_EXPIRES_DAYS });
}

export function setAccessToken(access: string): void {
  const options: Cookies.CookieAttributes = { ...defaultOptions };
  if (getRememberLoginPreference()) {
    options.expires = ACCESS_EXPIRES_DAYS;
  }
  Cookies.set(ACCESS_TOKEN_COOKIE, access, options);
}

export function clearAuthTokens(): void {
  Cookies.remove(ACCESS_TOKEN_COOKIE);
  Cookies.remove(REFRESH_TOKEN_COOKIE);
  Cookies.remove(REMEMBER_LOGIN_COOKIE);
}
