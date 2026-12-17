declare module 'jsonwebtoken' {
  const jwt: {
    sign(payload: string | Buffer | object, secret: string, options?: Record<string, unknown>): string;
    verify(token: string, secret: string, options?: Record<string, unknown>): unknown;
  };
  export default jwt;
}
