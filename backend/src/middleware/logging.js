import morgan from 'morgan';

// Compacte dev-logging, incl. status en duur
export const requestLogger = morgan(':method :url :status :res[content-length] - :response-time ms');
