package com.authapp.api;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional // undoes each test's changes
class RoleTests {

	@Autowired
	MockMvc mvc;

	@Autowired
	UserStore users;

	@Autowired
	TokenService tokens;

	long caller;
	long target;
	String authorization;

	@BeforeEach
	void addUsers() {
		caller = users.add("caller", "hash").orElseThrow().id();
		target = users.add("target", "hash").orElseThrow().id();
		authorization = "Bearer " + tokens.createAccessToken(caller);
	}

	@ParameterizedTest
	@CsvSource({ "user,403,403,403", "support,200,403,403", "admin,200,200,200", "not-in-the-file,403,403,403" })
	void eachRoleCanDoOnlyItsOwnActions(String role, int list, int change, int delete) throws Exception {
		users.setRole(caller, role);

		mvc.perform(get("/api/me").header("Authorization", authorization)).andExpect(status().isOk());
		mvc.perform(get("/api/roles").header("Authorization", authorization)).andExpect(status().is(change));
		mvc.perform(get("/api/users").header("Authorization", authorization)).andExpect(status().is(list));
		mvc.perform(patch("/api/users/" + target).header("Authorization", authorization)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"role\":\"support\"}")).andExpect(status().is(change));
		mvc.perform(delete("/api/users/" + target).header("Authorization", authorization))
			.andExpect(status().is(delete));
	}

	// The UI has no list of roles or of what they can do, so it depends on these.
	@Test
	void tellsTheClientWhatItNeedsToKnow() throws Exception {
		users.setRole(caller, "admin");

		mvc.perform(get("/api/me").header("Authorization", authorization))
			.andExpect(jsonPath("$.role").value("admin"))
			.andExpect(jsonPath("$.permissions").value(hasItem("users:delete")));
		mvc.perform(get("/api/roles").header("Authorization", authorization))
			.andExpect(jsonPath("$").value(hasItems("user", "support", "admin")));
	}

	@Test
	void unknownRoleIsRejected() throws Exception {
		users.setRole(caller, "admin");

		for (String body : new String[] { "{\"role\":\"boss\"}", "{\"role\":null}", "{}" }) {
			mvc.perform(patch("/api/users/" + target).header("Authorization", authorization)
				.contentType(MediaType.APPLICATION_JSON)
				.content(body)).andExpect(status().isBadRequest());
		}
	}

	@Test
	void needsALogin() throws Exception {
		mvc.perform(get("/api/roles")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/users")).andExpect(status().isUnauthorized());
		mvc.perform(patch("/api/users/" + target)).andExpect(status().isUnauthorized());
		mvc.perform(delete("/api/users/" + target)).andExpect(status().isUnauthorized());
	}

	@Test
	void deletedUsersTokenStopsWorking() throws Exception {
		users.delete(caller);

		mvc.perform(get("/api/me").header("Authorization", authorization)).andExpect(status().isUnauthorized());
	}

}
