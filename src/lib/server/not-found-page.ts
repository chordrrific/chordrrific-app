export function shouldRedirectNotFoundPage(input: {
	status: number;
	method: string;
	pathname: string;
	accept: string | null;
	isDataRequest: boolean;
}): boolean {
	return (
		input.status === 404 &&
		(input.method === 'GET' || input.method === 'HEAD') &&
		!input.isDataRequest &&
		input.accept?.split(',').some((type) => type.split(';')[0].trim() === 'text/html') === true &&
		input.pathname !== '/app' &&
		input.pathname !== '/api' &&
		!input.pathname.startsWith('/api/')
	);
}
