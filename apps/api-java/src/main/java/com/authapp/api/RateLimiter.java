package com.authapp.api;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.HandlerInterceptor;

// Limits how many requests each client IP can make in a time window. It runs before
// the controller, so a blocked request does no bcrypt work.
class RateLimiter implements HandlerInterceptor {

	private record Window(int attempts, Instant endsAt) {
	}

	private final int limit;
	private final Duration length;
	private final boolean onlyFailures;
	private final String message;

	// Keyed by client IP. In memory, so the counts reset on restart.
	private final Map<String, Window> windows = new ConcurrentHashMap<>();

	RateLimiter(int limit, Duration length, boolean onlyFailures, String message) {
		this.limit = limit;
		this.length = length;
		this.onlyFailures = onlyFailures;
		this.message = message;
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
			throws IOException {
		Instant now = Instant.now();
		windows.values().removeIf(window -> !window.endsAt().isAfter(now));

		// Count every attempt up front, so parallel requests can't slip past the limit.
		Window window = windows.merge(request.getRemoteAddr(), new Window(1, now.plus(length)),
				(current, first) -> new Window(current.attempts() + 1, current.endsAt()));
		if (window.attempts() <= limit) {
			return true;
		}

		response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
		response.setHeader("Retry-After", String.valueOf(Duration.between(now, window.endsAt()).toSeconds() + 1));
		response.setContentType("application/json");
		response.getWriter().write("{\"error\":\"" + message + "\"}");
		return false;
	}

	// If only failures count, take a successful attempt back off the total.
	@Override
	public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler,
			Exception ex) {
		if (onlyFailures && ex == null && response.getStatus() < 400) {
			windows.computeIfPresent(request.getRemoteAddr(),
					(ip, window) -> new Window(window.attempts() - 1, window.endsAt()));
		}
	}

}