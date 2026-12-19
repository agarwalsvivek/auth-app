package com.authapp.api;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

// Errors that Spring raises before a controller method runs. They get the same
// { "error": ... } body as api-node, not Spring's default one.
@RestControllerAdvice
class ErrorHandler {

	@ExceptionHandler(HttpMessageNotReadableException.class)
	@ResponseStatus(HttpStatus.BAD_REQUEST)
	Map<String, String> invalidJson() {
		return Map.of("error", "Invalid JSON");
	}

	@ExceptionHandler(NoResourceFoundException.class)
	@ResponseStatus(HttpStatus.NOT_FOUND)
	Map<String, String> notFound() {
		return Map.of("error", "Not found");
	}

}
