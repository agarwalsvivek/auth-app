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

// Checks the access token and permission before any endpoint marked with @RequireAuth.
// ErrorHandler turns the exceptions into { "error": ... } responses.
@Component
class AuthInterceptor implements HandlerInterceptor, WebMvcConfigurer {

	private static final String BEARER = "Bearer ";

	private final TokenService tokenService;
	private final UserStore users;
	private final Roles roles;

	AuthInterceptor(TokenService tokenService, UserStore users, Roles roles) {
		this.tokenService = tokenService;
		this.users = users;
		this.roles = roles;
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(this);
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		RequireAuth required = handler instanceof HandlerMethod method
				? method.getMethodAnnotation(RequireAuth.class) : null;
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
		String permission = required.permission();
		if (!permission.isEmpty() && !roles.permissionsOf(user.role()).contains(permission)) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed");
		}
		request.setAttribute("user", user);
		return true;
	}

}
