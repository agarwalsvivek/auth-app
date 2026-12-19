package com.authapp.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

// Checks the access token and role before any endpoint marked with @RequireRole.
// ErrorHandler turns the exceptions into { "error": ... } responses.
@Component
class AuthInterceptor implements HandlerInterceptor, WebMvcConfigurer {

	private static final String BEARER = "Bearer ";

	private final TokenService tokenService;
	private final UserStore users;

	AuthInterceptor(TokenService tokenService, UserStore users) {
		this.tokenService = tokenService;
		this.users = users;
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(this);
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		RequireRole required = handler instanceof HandlerMethod method
				? method.getMethodAnnotation(RequireRole.class) : null;
		if (required == null) {
			return true;
		}

		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (authorization == null || !authorization.startsWith(BEARER)) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not logged in");
		}
		// Loads the user from the database each time, so that deleting a user or changing
		// their role takes effect at once, not when their access token expires.
		UserStore.User user = tokenService.verifyAccessToken(authorization.substring(BEARER.length()))
			.flatMap(users::find)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired token"));
		if (user.role().compareTo(required.value()) < 0) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed");
		}
		request.setAttribute("user", user);
		return true;
	}

}
