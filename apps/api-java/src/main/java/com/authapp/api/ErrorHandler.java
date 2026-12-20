package com.authapp.api;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import tools.jackson.core.exc.StreamConstraintsException;

// Gives errors the same { "error": ... } body as api-node, not Spring's default one.
@RestControllerAdvice
class ErrorHandler {

	// Invalid JSON, or a body over the size limit in application.yaml.
	@ExceptionHandler(HttpMessageNotReadableException.class)
	ResponseEntity<Map<String, String>> unreadableBody(HttpMessageNotReadableException e) {
		if (e.getCause() instanceof StreamConstraintsException) {
			return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE).body(Map.of("error", "Request is too large"));
		}
		return ResponseEntity.badRequest().body(Map.of("error", "Invalid JSON"));
	}

	// No such path, or an id in the path that isn't a number.
	@ExceptionHandler({ NoResourceFoundException.class, MethodArgumentTypeMismatchException.class })
	@ResponseStatus(HttpStatus.NOT_FOUND)
	Map<String, String> notFound() {
		return Map.of("error", "Not found");
	}

	// Thrown by our own code, with the message to show.
	@ExceptionHandler(ResponseStatusException.class)
	ResponseEntity<Map<String, String>> status(ResponseStatusException e) {
		return ResponseEntity.status(e.getStatusCode()).body(Map.of("error", e.getReason()));
	}

}
