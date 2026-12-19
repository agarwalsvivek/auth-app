package com.authapp.api;

import java.util.List;
import java.util.Map;
import java.util.Set;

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
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;

// Managing users and their roles.
@RestController
@RequestMapping("/api")
@SecurityRequirement(name = "bearer")
@ApiResponse(responseCode = "401", description = "Not logged in")
@ApiResponse(responseCode = "403", description = "Not allowed")
public class UserController {

	record RoleChange(String role) {
	}

	private final UserStore users;
	private final Roles roles;

	UserController(UserStore users, Roles roles) {
		this.users = users;
		this.roles = roles;
	}

	@GetMapping("/roles")
	@RequireAuth(permission = "users:change-role")
	@Operation(description = "Needs the permission users:change-role.")
	@ApiResponse(responseCode = "200", description = "The roles that a user can be given")
	Set<String> roles() {
		return roles.names();
	}

	@GetMapping("/users")
	@RequireAuth(permission = "users:list")
	@Operation(description = "Needs the permission users:list.")
	@ApiResponse(responseCode = "200", description = "All users, by username")
	List<UserStore.User> list() {
		return users.list();
	}

	@PatchMapping("/users/{id}")
	@RequireAuth(permission = "users:change-role")
	@Operation(description = "Changes a user's role. Needs the permission users:change-role.")
	@ApiResponse(responseCode = "200", description = "The changed user")
	@ApiResponse(responseCode = "400", description = "Missing or unknown role")
	@ApiResponse(responseCode = "404", description = "User not found")
	@ApiResponse(responseCode = "409", description = "This is the last admin")
	UserStore.User changeRole(@PathVariable long id, @RequestBody(required = false) RoleChange body) {
		String role = body == null ? null : body.role();
		if (!roles.names().contains(role)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
					"Role must be one of: " + String.join(", ", roles.names()));
		}

		UserStore.User user = find(id);
		if (!users.setRole(id, role)) {
			throw lastAdmin();
		}
		return new UserStore.User(id, user.username(), role, user.createdAt());
	}

	@DeleteMapping("/users/{id}")
	@RequireAuth(permission = "users:delete")
	@Operation(description = "Needs the permission users:delete.")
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
