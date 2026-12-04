/** The XSRF-TOKEN cookie Laravel sets, for the X-XSRF-TOKEN header. */
export function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1]!) : '';
}
