package com.authapp.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional // undoes each test's changes
class SignUpTests {

	@Autowired
	MockMvc mvc;

	@Test
	void limitsTheSizeOfAUsernameAndOfTheWholeRequest() throws Exception {
		register("u".repeat(20), 201);
		register("u".repeat(51), 400);
		register("u".repeat(200_000), 413);
	}

	private void register(String username, int expectedStatus) throws Exception {
		mvc.perform(post("/api/register").contentType(MediaType.APPLICATION_JSON)
			.content("{\"username\":\"" + username + "\",\"password\":\"secret\"}"))
			.andExpect(status().is(expectedStatus));
	}

}
