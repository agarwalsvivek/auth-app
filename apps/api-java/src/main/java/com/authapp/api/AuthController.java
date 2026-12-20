package com.authapp.api;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api")
public class AuthController {

	private static final String REFRESH_COOKIE = "refresh_token";

	private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
	// Compared against when the username is unknown, so that login takes just as long.
	private final String dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());

	private final UserStore users;
	private final Roles roles;
	private final TokenService tokenService;
	private final RefreshTokenService refreshTokenService;
	private final boolean secureCookies;

	AuthController(UserStore users, Roles roles, TokenService tokenService,
			RefreshTokenService refreshTokenService, @Value("${NODE_ENV:}") String nodeEnv) {
		this.users = users;
		this.roles = roles;
		this.tokenService = tokenService;
		this.refreshTokenService = refreshTokenService;
		// Same .env setting as api-node: production runs behind HTTPS.
		this.secureCookies = nodeEnv.equals("production");
	}

	@PostMapping("/register")
	@ApiResponse(responseCode = "201", description = "Account created")
	@ApiResponse(responseCode = "400", description = "Missing or invalid username or password")
	@ApiResponse(responseCode = "409", description = "Username already taken")
	@ApiResponse(responseCode = "429", description = "Too many sign-up attempts")
	ResponseEntity<Map<String, Object>> register(@RequestBody(required = false) JsonNode body,
			@Parameter(hidden = true) @CookieValue(name = REFRESH_COOKIE, defaultValue = "") String oldToken) {
		String username = readString(body, "username");
		String password = readString(body, "password");

		if (username.isEmpty() || password.isEmpty()) {
			return error(HttpStatus.BAD_REQUEST, "Username and password required");
		}
		if (username.length() > 20) {
			return error(HttpStatus.BAD_REQUEST, "Username must be at most 20 characters");
		}
		if (password.length() < 5) {
			return error(HttpStatus.BAD_REQUEST, "Password must be at least 5 characters");
		}
		// bcrypt can't hash more than 72 bytes.
		if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
			return error(HttpStatus.BAD_REQUEST, "Password is too long");
		}

		return users.add(username, passwordEncoder.encode(password))
			.map(user -> {
				refreshTokenService.revoke(oldToken);
				return issueTokens(HttpStatus.CREATED, user);
			})
			.orElseGet(() -> error(HttpStatus.CONFLICT, "Username already taken"));
	}

	@PostMapping("/login")
	@ApiResponse(responseCode = "200", description = "Logged in")
	@ApiResponse(responseCode = "401", description = "Invalid username or password")
	@ApiResponse(responseCode = "429", description = "Too many failed logins")
	ResponseEntity<Map<String, Object>> login(@RequestBody(required = false) JsonNode body,
			@Parameter(hidden = true) @CookieValue(name = REFRESH_COOKIE, defaultValue = "") String oldToken) {
		String password = readString(body, "password");

		// Same error and same bcrypt work for an unknown user and a wrong password,
		// so a caller can't find out which usernames exist.
		Optional<UserStore.User> user = users.find(readString(body, "username"));
		String hash = user.flatMap(found -> users.findPasswordHash(found.id())).orElse(dummyHash);
		boolean passwordOk = passwordEncoder.matches(password, hash);
		if (user.isEmpty() || !passwordOk) {
			return error(HttpStatus.UNAUTHORIZED, "Invalid username or password");
		}
		refreshTokenService.revoke(oldToken);
		return issueTokens(HttpStatus.OK, user.get());
	}

	// Swaps a valid refresh token for a new access token and a new refresh token.
	@PostMapping("/refresh")
	@ApiResponse(responseCode = "200", description = "New tokens")
	@ApiResponse(responseCode = "401", description = "Not logged in")
	ResponseEntity<Map<String, Object>> refresh(
			@Parameter(hidden = true) @CookieValue(name = REFRESH_COOKIE, defaultValue = "") String refreshToken) {
		return refreshTokenService.consume(refreshToken)
			.flatMap(users::find) // empty if deleted since
			.map(user -> issueTokens(HttpStatus.OK, user))
			.orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
				.header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO)) // deletes it
				.body(Map.of("error", "Not logged in")));
	}

	@GetMapping("/me")
	@RequireAuth
	@SecurityRequirement(name = "bearer")
	@ApiResponse(responseCode = "200", description = "The logged-in user")
	@ApiResponse(responseCode = "401", description = "Not logged in")
	Map<String, Object> me(@Parameter(hidden = true) @RequestAttribute UserStore.User user) {
		return Map.of("username", user.username(), "role", user.role(), "permissions",
				roles.permissionsOf(user.role()));
	}

	@PostMapping("/logout")
	ResponseEntity<Map<String, Boolean>> logout(
			@Parameter(hidden = true) @CookieValue(name = REFRESH_COOKIE, defaultValue = "") String refreshToken) {
		refreshTokenService.revoke(refreshToken);
		return ResponseEntity.ok()
			.header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO)) // deletes it
			.body(Map.of("ok", true));
	}

	// Anything that isn't a string becomes "", which the endpoints treat as missing.
	// A String parameter or field would turn the number 12345 into "12345" instead.
	private static String readString(JsonNode body, String field) {
		return body == null ? "" : body.path(field).stringValue("");
	}

	// The access token goes in the body, the refresh token in a cookie that JavaScript
	// can't read. The UI decides what to show by the permissions. The role is only for
	// display.
	private ResponseEntity<Map<String, Object>> issueTokens(HttpStatus status, UserStore.User user) {
		String refreshToken = refreshTokenService.create(user.id());
		return ResponseEntity.status(status)
			.header(HttpHeaders.SET_COOKIE, refreshCookie(refreshToken, RefreshTokenService.TTL))
			.body(Map.of("username", user.username(), "role", user.role(), "permissions",
					roles.permissionsOf(user.role()), "accessToken", tokenService.createAccessToken(user.id())));
	}

	private String refreshCookie(String value, Duration maxAge) {
		return ResponseCookie.from(REFRESH_COOKIE, value)
			.httpOnly(true)
			.secure(secureCookies)
			.sameSite("Strict")
			.path("/api") // only sent to API routes
			.maxAge(maxAge)
			.build()
			.toString();
	}

	private static ResponseEntity<Map<String, Object>> error(HttpStatus status, String message) {
		return ResponseEntity.status(status).body(Map.of("error", message));
	}

}