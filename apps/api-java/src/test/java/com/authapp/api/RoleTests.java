package com.authapp.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
	@CsvSource({ "user,403,403,403", "support,200,403,403", "admin,200,200,200" })
	void eachRoleCanDoOnlyItsOwnActions(Role role, int list, int change, int delete) throws Exception {
		users.setRole(caller, role);

		mvc.perform(get("/api/users").header("Authorization", authorization)).andExpect(status().is(list));
		mvc.perform(patch("/api/users/" + target).header("Authorization", authorization)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"role\":\"support\"}")).andExpect(status().is(change));
		mvc.perform(delete("/api/users/" + target).header("Authorization", authorization))
			.andExpect(status().is(delete));
	}

	@Test
	void needsALogin() throws Exception {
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
