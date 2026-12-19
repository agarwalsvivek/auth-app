package com.authapp.api;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;

// Managing users.
@RestController
@RequestMapping("/api/users")
@SecurityRequirement(name = "bearer")
@ApiResponse(responseCode = "401", description = "Not logged in")
@ApiResponse(responseCode = "403", description = "Not allowed")
public class UserController {

	// A String, not a Role, so that an unknown role gets its own error message.
	record RoleChange(@Schema(implementation = Role.class) String role) {
	}

	private static final String ROLES = Arrays.stream(Role.values()).map(Role::name).collect(Collectors.joining(", "));

	private final UserStore users;

	UserController(UserStore users) {
		this.users = users;
	}

	@GetMapping
	@RequireRole(Role.support)
	@Operation(description = "Needs the role support or admin.")
	@ApiResponse(responseCode = "200", description = "All users, by username")
	List<UserStore.User> list() {
		return users.list();
	}

	@PatchMapping("/{id}")
	@RequireRole(Role.admin)
	@Operation(description = "Changes a user's role. Needs the role admin.")
	@ApiResponse(responseCode = "200", description = "The changed user")
	@ApiResponse(responseCode = "400", description = "Missing or unknown role")
	@ApiResponse(responseCode = "404", description = "User not found")
	@ApiResponse(responseCode = "409", description = "This is the last admin")
	UserStore.User changeRole(@PathVariable long id, @RequestBody(required = false) RoleChange body) {
		Role role = Arrays.stream(Role.values())
			.filter(value -> body != null && value.name().equals(body.role()))
			.findFirst()
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role must be one of: " + ROLES));

		UserStore.User user = find(id);
		if (!users.setRole(id, role)) {
			throw lastAdmin();
		}
		return new UserStore.User(id, user.username(), role, user.createdAt());
	}

	@DeleteMapping("/{id}")
	@RequireRole(Role.admin)
	@Operation(description = "Needs the role admin.")
	@ApiResponse(responseCode = "200", description = "User deleted")
	@ApiResponse(responseCode = "404", description = "User not found")
	@ApiResponse(responseCode = "409", description = "This is the last admin")
	Map<String, Boolean> delete(@PathVariable long id) {
		find(id);
		if (!users.delete(id)) {
			throw lastAdmin();
		}
		return Map.of("ok", true);
	}

	private UserStore.User find(long id) {
		return users.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
	}

	private static ResponseStatusException lastAdmin() {
		return new ResponseStatusException(HttpStatus.CONFLICT, "There must be at least one admin");
	}

}
