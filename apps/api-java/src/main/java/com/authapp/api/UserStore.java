package com.authapp.api;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

// Users in the SQLite database. Usernames match in any case: see data/schema.sql.
@Service
public class UserStore {

	// The username is as it was registered. The password hash is left out, so that it
	// can't end up in a response.
	record User(long id, String username, Role role, String createdAt) {
	}

	private static final String SELECT = """
			SELECT id, username, role, strftime('%Y-%m-%dT%H:%M:%SZ', created_at) AS created_at FROM users
			""";
	// Makes a change to the last admin do nothing, so there is always someone who can
	// manage roles. Being part of the change itself, it also works for parallel requests.
	private static final String NOT_LAST_ADMIN = """
			(role <> 'admin' OR (SELECT count(*) FROM users WHERE role = 'admin') > 1)
			""";

	private final JdbcClient jdbc;

	UserStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	// New users always get the role "user". Returns empty if the username is already
	// taken. The insert checks and saves in one step, so two simultaneous sign-ups
	// can't both take the same username.
	Optional<User> add(String username, String passwordHash) {
		int added = jdbc
			.sql("INSERT INTO users (username, password_hash) VALUES (?, ?) ON CONFLICT (username) DO NOTHING")
			.params(username, passwordHash)
			.update();
		return added == 1 ? find(username) : Optional.empty();
	}

	List<User> list() {
		return jdbc.sql(SELECT + "ORDER BY username").query(User.class).list();
	}

	Optional<User> find(long id) {
		return jdbc.sql(SELECT + "WHERE id = ?").param(id).query(User.class).optional();
	}

	Optional<User> find(String username) {
		return jdbc.sql(SELECT + "WHERE username = ?").param(username).query(User.class).optional();
	}

	Optional<String> findPasswordHash(long id) {
		return jdbc.sql("SELECT password_hash FROM users WHERE id = ?").param(id).query(String.class).optional();
	}

	// Returns false if the user is the last admin, who must stay one.
	boolean setRole(long id, Role role) {
		return jdbc.sql("UPDATE users SET role = :role WHERE id = :id AND (:role = 'admin' OR " + NOT_LAST_ADMIN + ")")
			.param("role", role.name())
			.param("id", id)
			.update() == 1;
	}

	// Returns false if the user is the last admin, who can't be deleted.
	boolean delete(long id) {
		return jdbc.sql("DELETE FROM users WHERE id = ? AND " + NOT_LAST_ADMIN).param(id).update() == 1;
	}

}
