package com.fahimzahin.gitscope;

import org.junit.jupiter.api.Test;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Autowired;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class GitScopeApplicationTests {

	@Autowired
	MeterRegistry registry;

	@Test
	void contextLoads() {
		for (String cache : new String[]{"github.profile", "github.repositories", "github.contributions", "github.commits"}) {
			assertNotNull(registry.find("cache.gets").tag("cache", cache).tag("result", "hit").functionCounter());
		}
	}

}
